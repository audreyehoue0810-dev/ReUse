import { z } from 'zod';
import { pool } from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';
import { deleteUploadedImage, saveUploadedImage } from '../services/uploadService.js';

function isDemoAccountEmail(email) {
  return Boolean(email && email.toLowerCase().endsWith('@reuse.ci'));
}

const startConvSchema = z.object({
  recipientId: z.coerce.number().int().positive(),
  itemId: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable()
  ),
});

const sendMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .max(2000, 'Message trop long (2000 caractères max)')
    .optional()
    .default(''),
  assistant_enabled: z.preprocess(
    (v) => (v === undefined ? true : v !== 'false' && v !== false && v !== '0'),
    z.boolean()
  ),
});

const CONDITION_LABELS = {
  new: 'neuf',
  like_new: 'très bon état',
  good: 'bon état',
  fair: 'état satisfaisant',
};

function formatFCFA(amount) {
  return Number(amount || 0).toLocaleString('fr-FR');
}

/**
 * Extrait un montant numérique FCFA depuis un message de négociation
 * (ex: "[Offre de négociation] Je propose 8 000 FCFA", "j'ai 10000 seulement", "10k").
 */
function extractProposedAmount(text, itemType = null) {
  if (!text) return null;

  // Ignore les numéros de téléphone (8-10 chiffres commençant par 0 ou +225) et horaires (15h30, 15:30)
  const sanitized = text
    .replace(/\+?225[\s.-]*\d[\d\s.-]{6,}/g, ' ')
    .replace(/\b0\d[\d\s.-]{7,}/g, ' ')
    .replace(/\b\d{1,2}\s*[h:]\s*\d{0,2}\b/gi, ' ');

  const kMatch = sanitized.match(/(\d+(?:[.,]\d+)?)\s*k\b/i);
  if (kMatch) {
    const val = Number(kMatch[1].replace(',', '.')) * 1000;
    if (Number.isFinite(val) && val >= 50) return Math.round(val);
  }

  const offerMatch = sanitized.match(
    /(?:propose|offre|prix|payer|prendre\s*[àa]|mettre|donner|n[ée]gocier\s*[àa]?|laisse[rz]?\s*(?:moi\s*)?[àa]?|j['’]ai(?:\s+que)?|je\s*n['’]ai\s*que|avec|pour|c['’]est\s*bon\s*[àa]?)\s*[:=]?\s*(\d[\d\s.,]*)/i
  );
  const fcfaMatch = sanitized.match(/(\d[\d\s.,]*)\s*(?:fcfa|cfa|francs?|f\b)/i);
  const rawExplicit = offerMatch?.[1] || fcfaMatch?.[1];

  if (rawExplicit) {
    const normalized = rawExplicit.replace(/[\s\u00A0\u202F]/g, '').replace(',', '.');
    const val = Number(normalized);
    if (Number.isFinite(val) && val >= 50) return val;
  }

  // En contexte de vente, un nombre isolé >= 100 correspond presque toujours à un prix proposé
  if (itemType === 'sale') {
    const standalone = sanitized.match(/\b(\d{3,8}(?:[.,]\d{1,2})?)\b/);
    if (standalone) {
      const val = Number(standalone[1].replace(',', '.'));
      if (Number.isFinite(val) && val >= 100 && val <= 50_000_000) {
        return val;
      }
    }
  }

  return null;
}

const NEGOTIATION_CONCLUSION_DELAY_MS = 10000;
const pendingAcceptanceTimers = new Map();

function roundPriceNice(n) {
  const num = Number(n || 0);
  if (num >= 2000) return Math.round(num / 100) * 100;
  return Math.max(100, Math.round(num));
}

function extractExplicitFcfaAmounts(text) {
  if (!text) return [];
  const matches = [];
  const regex = /(\d[\d\s\u00A0\u202F.,]*)\s*(?:fcfa|cfa)\b/gi;
  let m;
  while ((m = regex.exec(text)) !== null) {
    const val = Number(m[1].replace(/[\s\u00A0\u202F]/g, '').replace(',', '.'));
    if (Number.isFinite(val) && val >= 50) matches.push(val);
  }
  return matches;
}

/**
 * Génère une réponse naturelle, fluide et humaine du vendeur ReUse
 * en tenant compte de l'historique réel de négociation. L'acceptation n'intervient
 * que lorsque les deux parties tombent d'accord à l'issue de la discussion (délai 30s).
 */
function normalizeForMatch(str) {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, "'");
}

function buildSellerAssistantReply({
  userText,
  hasImage,
  sellerName,
  itemTitle,
  itemDescription,
  categoryName,
  itemType,
  itemPrice,
  itemCity,
  itemCondition,
  itemStatus,
  buyerTxStatus = null,
  buyerTxPrice = null,
  pendingAcceptanceActive = null,
  isDemoSeller,
  history = [],
  buyerId,
}) {
  const text = (userText || '').trim();
  const norm = normalizeForMatch(text);
  const hasItem = Boolean(itemTitle);
  const titleLabel = hasItem ? `« ${itemTitle} »` : 'votre demande';
  const listedPrice = Number(itemPrice || 0);
  const offeredAmount = extractProposedAmount(text, itemType);
  const cityLabel = itemCity || 'Abidjan';
  const conditionLabel = CONDITION_LABELS[itemCondition] || 'bon état';
  const cleanDescription = (itemDescription || '').trim();

  const assistantTurns = history.filter((m) => m.is_assistant);
  const buyerTurns = history.filter((m) => m.sender_id === buyerId && !m.is_assistant);
  const lastAssistantText = normalizeForMatch(assistantTurns[assistantTurns.length - 1]?.content || '');

  // Récupère le dernier prix de contre-offre cité par le vendeur dans l'historique
  let lastSellerCounter = null;
  for (let i = assistantTurns.length - 1; i >= 0; i -= 1) {
    const amounts = extractExplicitFcfaAmounts(assistantTurns[i].content || '').filter(
      (v) => v !== listedPrice
    );
    if (amounts.length > 0) {
      lastSellerCounter = amounts[amounts.length - 1];
      break;
    }
  }

  // Récupère le dernier montant proposé par l'acheteur dans le fil
  let buyerLastProposed = null;
  for (let i = buyerTurns.length - 1; i >= 0; i -= 1) {
    const amt = extractProposedAmount(buyerTurns[i].content || '', itemType);
    if (amt !== null) {
      buyerLastProposed = amt;
      break;
    }
  }

  const buyerPriceTurnsCount =
    buyerTurns.filter((m) => extractProposedAmount(m.content || '', itemType) !== null).length +
    (buyerTxPrice ? 1 : 0);

  const hadPreviousOfferDiscussion =
    Boolean(buyerTxPrice) ||
    lastSellerCounter !== null ||
    buyerLastProposed !== null ||
    assistantTurns.some((m) => /fcfa|offre|negocier|compromis|conclure|laisser/i.test(normalizeForMatch(m.content || '')));

  if (!hasItem) {
    if (hasImage) {
      return {
        text: `Merci pour la photo ! Dites-moi quel article vous intéresse pour qu’on puisse en discuter.`,
        scheduleAcceptanceAmount: null,
      };
    }
    if (/\b(?:bonjour|salut|bonsoir|coucou|cc|slt|hello)\b/.test(norm)) {
      return {
        text: `Bonjour ! Je suis ${sellerName}. De quel article souhaitez-vous parler aujourd’hui ?`,
        scheduleAcceptanceAmount: null,
      };
    }
    return {
      text: `Bien reçu ! Précisez l’article qui vous intéresse ou ouvrez la discussion depuis sa fiche produit pour qu’on puisse échanger directement.`,
      scheduleAcceptanceAmount: null,
    };
  }

  const isThisBuyerOrderConfirmed = ['accepted', 'completed'].includes(buyerTxStatus);

  if (itemStatus && itemStatus !== 'available' && !isThisBuyerOrderConfirmed) {
    return {
      text: `Désolé, ${titleLabel} n’est plus disponible (cet article a déjà été commandé ou retiré). N’hésitez pas à regarder mes autres annonces dans ${categoryName || 'le Marketplace'} !`,
      scheduleAcceptanceAmount: null,
    };
  }

  if (isThisBuyerOrderConfirmed) {
    if (
      /\b(?:rendez[\s-]*vous|rdv|convenir|quartier|lieu|demain|aujourd'hui|heure|passer|recuperer|merci|super|ok|d'accord|ca\s+marche)\b/.test(
        norm
      )
    ) {
      return {
        text: `C’est bien noté pour votre commande de ${titleLabel} ! On se retrouve comme convenu vers ${cityLabel}. Merci et à tout à l’heure !`,
        scheduleAcceptanceAmount: null,
      };
    }
    return {
      text: `Votre commande pour ${titleLabel} est bien confirmée ! Précisez-moi simplement votre heure de passage vers ${cityLabel}.`,
      scheduleAcceptanceAmount: null,
    };
  }

  // Si la validation finale est déjà lancée, rassure sans relancer un second timer
  if (
    pendingAcceptanceActive &&
    offeredAmount === null &&
    /\b(?:merci|ok|d'accord|daccord|parfait|super|top|ca\s+marche|oui|c'est\s+bon)\b/.test(norm)
  ) {
    return {
      text: `Bien reçu ! Votre proposition à ${formatFCFA(pendingAcceptanceActive.amount)} FCFA a été envoyée, veuillez patienter un instant.`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 1. Cas d'envoi d'une photo
  if (hasImage && !text) {
    return {
      text: `Merci pour la photo concernant ${titleLabel} ! Dites-moi ce que vous proposez ou quand vous souhaiteriez passer vers ${cityLabel}.`,
      scheduleAcceptanceAmount: null,
    };
  }
  if (hasImage) {
    return {
      text: `Merci pour votre photo et votre message au sujet de ${titleLabel} ! On peut continuer la discussion ici ou convenir d’un prix vers ${cityLabel}.`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 2. Cas d'une vente avec montant proposé dans le chat
  if (itemType === 'sale' && offeredAmount !== null && listedPrice > 0) {
    const ratio = offeredAmount / listedPrice;
    const minNegotiablePrice = roundPriceNice(listedPrice * 0.65);
    const referenceTarget = lastSellerCounter || listedPrice;
    const counter = roundPriceNice(Math.max(minNegotiablePrice, (offeredAmount + referenceTarget) / 2));
    const hasPriorSellerReply = assistantTurns.length >= 1;

    // 2a. Prix trop bas (< 65% du prix affiché) : on ne valide JAMAIS, on explique que c'est trop bas
    if (offeredAmount < minNegotiablePrice) {
      return {
        text: hasPriorSellerReply
          ? `${formatFCFA(offeredAmount)} FCFA reste encore un peu bas par rapport au prix affiché (${formatFCFA(listedPrice)} FCFA) pour ${titleLabel}. Mon prix de négociation commence autour de ${formatFCFA(minNegotiablePrice)} FCFA — proposez un autre montant dans cette zone et on conclut !`
          : `Bonjour ! ${formatFCFA(offeredAmount)} FCFA est un peu bas par rapport au prix de ${titleLabel} (${formatFCFA(listedPrice)} FCFA). Je peux négocier autour de ${formatFCFA(counter)} FCFA (au minimum ${formatFCFA(minNegotiablePrice)} FCFA). Quel autre prix proposez-vous ?`,
        scheduleAcceptanceAmount: null,
      };
    }

    // 2b. Tout premier message dans la conversation : discussion naturelle, pas d'acceptation instantanée
    if (!hasPriorSellerReply) {
      if (ratio >= 0.85) {
        return {
          text: `Bonjour ! Merci pour votre proposition de ${formatFCFA(offeredAmount)} FCFA pour ${titleLabel}. C’est un bon prix ! On peut conclure là-dessus — confirmez-moi simplement « ok » ou dites-moi si la remise vers ${cityLabel} vous convient pour finaliser.`,
          scheduleAcceptanceAmount: null,
        };
      }
      return {
        text: `Bonjour ! Pour ${titleLabel} (affiché à ${formatFCFA(listedPrice)} FCFA), ${formatFCFA(offeredAmount)} FCFA fait un peu juste mais on peut s’entendre. Je peux vous le laisser à ${formatFCFA(counter)} FCFA, ça vous convient ?`,
        scheduleAcceptanceAmount: null,
      };
    }

    // 2c. En cours de négociation : le nouveau prix rentre dans le prix de négociation du revendeur (>= 65%)
    if (isDemoSeller) {
      return {
        text: `Bien reçu ! Votre proposition de ${formatFCFA(offeredAmount)} FCFA pour ${titleLabel} a été envoyée, veuillez patienter un instant.`,
        scheduleAcceptanceAmount: offeredAmount,
      };
    }

    return {
      text: `Merci, votre proposition de ${formatFCFA(offeredAmount)} FCFA pour ${titleLabel} est bien notée et transmise à ${sellerName} pour confirmation.`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 3. Suite directe à une question du vendeur sur le jour / l'heure / le quartier du rendez-vous
  const assistantAskedForSlot =
    lastAssistantText.includes('quel jour') ||
    lastAssistantText.includes('quelle heure') ||
    lastAssistantText.includes('creneau') ||
    lastAssistantText.includes('rendez-vous');
  if (
    assistantAskedForSlot &&
    /\b(?:demain|aujourd'hui|ce\s+soir|ce\s+matin|cet\s+apres|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|\d{1,2}\s*h|\d{1,2}:\d{2}|matin|midi|soir|apres[\s-]*midi)\b/.test(
      norm
    )
  ) {
    return {
      text: `Parfait, c’est bien noté pour « ${text} » vers ${cityLabel} concernant ${titleLabel} ! Si le prix vous convient aussi, dites-moi « ok » ou proposez votre offre pour qu’on conclue.`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 4. Demande de rendez-vous / rencontre / lieu / horaire (avec ou sans tiret, sans accent)
  if (
    /\b(?:rendez[\s-]*vous|rdv|convenir|rencontre|rencontrer|se\s+voir|on\s+se\s+voit|passer\s+(?:le\s+)?voir|passer\s+prendre|venir\s+chercher|recuperer|quartier|lieu|ou\b|cocody|yopougon|marcory|plateau|treichville|abobo|koumassi|angre|riviera|adjame|port[\s-]*bouet|bingerville|zone\s*4|deux[\s-]*plateaux)\b/.test(
      norm
    )
  ) {
    return {
      text: `Oui, c’est tout à fait possible de convenir d’un rendez-vous pour ${titleLabel} ! L’article est disponible du côté de ${cityLabel}. Quel jour et à quelle heure souhaitez-vous passer ?`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 5. L'acheteur veut acheter / commander directement
  if (
    /\b(?:acheter|commander|je\s+prends|je\s+le\s+prends|je\s+la\s+prends|je\s+veux\s+l'acheter|je\s+veux\s+prendre|finaliser)\b/.test(
      norm
    )
  ) {
    if (itemType === 'sale') {
      const agreed = lastSellerCounter || (buyerLastProposed && buyerLastProposed >= roundPriceNice(listedPrice * 0.65) ? buyerLastProposed : null);
      if (isDemoSeller && agreed && hadPreviousOfferDiscussion) {
        return {
          text: `Bien reçu ! Votre proposition à ${formatFCFA(agreed)} FCFA pour ${titleLabel} a été envoyée, veuillez patienter un instant.`,
          scheduleAcceptanceAmount: agreed,
        };
      }
      return {
        text: `Avec plaisir ! ${titleLabel} est à ${formatFCFA(listedPrice)} FCFA. Cliquez sur « Voir l’annonce » puis « Acheter », ou dites-moi le prix que vous proposez pour qu’on négocie !`,
        scheduleAcceptanceAmount: null,
      };
    }
    return {
      text: `Avec plaisir ! Vous pouvez envoyer votre demande directement depuis la fiche de ${titleLabel} (« Voir l’annonce ») pour bloquer l’article.`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 6. Question précise sur les caractéristiques, taille, capacité, contenu ou description réelle
  if (
    /\b(?:taille|pointure|dimension|capacite|litre|litres|go|ram|couleur|marque|modele|inclus|boite|stylet|cable|chargeur|accessoire|accessoires|description|caracteristique|age|mois|poids|kg|cm|pouces|watt|puissance|contient|vient\s+avec|avec\s+quoi)\b/.test(
      norm
    )
  ) {
    const descSnippet = cleanDescription
      ? `Voici les précisions pour ${titleLabel} : ${cleanDescription}`
      : `${titleLabel} est en ${conditionLabel}.`;
    return {
      text: `${descSnippet} (État : ${conditionLabel}, disponible vers ${cityLabel}). Est-ce que ça vous convient ou voulez-vous proposer un prix ?`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 7. Question sur le prix ("c'est combien ?", "quel est le prix ?", "tarif")
  if (/\b(?:combien|coute|tarif|quel\s+prix|quel\s+est\s+le\s+prix)\b/.test(norm)) {
    if (itemType === 'sale') {
      return {
        text: `${titleLabel} est affiché à ${formatFCFA(listedPrice)} FCFA (${conditionLabel}). La négociation est ouverte : dites-moi combien vous pouvez mettre !`,
        scheduleAcceptanceAmount: null,
      };
    }
    if (itemType === 'gift') {
      return {
        text: `${titleLabel} est un don gratuit (0 FCFA) proposé vers ${cityLabel} ! Quel jour voulez-vous passer le récupérer ?`,
        scheduleAcceptanceAmount: null,
      };
    }
    return {
      text: `${titleLabel} est proposé en échange${cleanDescription ? ` (${cleanDescription})` : ''}. Dites-moi quel objet vous proposez en échange !`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 8. Question sur le paiement ou la livraison
  if (
    /\b(?:paiement|payer|paie|wave|orange\s+money|mtn|moov|especes|cash|livrer|livraison|expedi|envoyer\s+a)\b/.test(
      norm
    )
  ) {
    return {
      text: `Oui, bien sûr ! Pour ${titleLabel}, vous pouvez payer en espèces ou par Mobile Money (Wave / Orange Money) lors de la remise vers ${cityLabel} après vérification de l’article.`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 9. Désaccord, refus, "cela ne me convient pas", "trop cher", "trop loin", hésitation ou annulation
  if (
    /\b(?:ne\s+(?:me\s+)?convient\s+pas|convient\s+pas|ne\s+(?:me\s+)?va\s+pas|pas\s+d'accord|pas\s+ok|trop\s+cher|trop\s+eleve|hors\s+budget|pas\s+dans\s+mon\s+budget|pas\s+assez|non\b|impossible|refus|pas\s+possible|trop\s+loin|c'est\s+loin|pas\s+interesse|plus\s+interesse|annuler|je\s+laisse|laisser\s+tomber)\b/.test(
      norm
    )
  ) {
    if (/\b(?:annuler|je\s+laisse|laisser\s+tomber|pas\s+interesse|plus\s+interesse)\b/.test(norm)) {
      return {
        text: `C’est bien noté, aucun problème ! Merci d’avoir prévenu concernant ${titleLabel}. N’hésitez pas si vous voyez un autre article qui vous plaît sur ReUse.`,
        scheduleAcceptanceAmount: null,
      };
    }

    if (/\b(?:trop\s+loin|c'est\s+loin)\b/.test(norm)) {
      return {
        text: `Je comprends pour la distance ! ${titleLabel} est vers ${cityLabel}, mais on peut voir pour un point de rencontre intermédiaire à Abidjan. Dans quel quartier êtes-vous ?`,
        scheduleAcceptanceAmount: null,
      };
    }

    if (
      lastAssistantText.includes('quel jour') ||
      lastAssistantText.includes('quelle heure') ||
      lastAssistantText.includes('rendez-vous') ||
      lastAssistantText.includes('creneau')
    ) {
      return {
        text: `Pas de souci ! Proposez-moi directement le jour, l’heure ou le quartier à Abidjan qui vous arrange le mieux.`,
        scheduleAcceptanceAmount: null,
      };
    }

    if (itemType === 'sale' && listedPrice > 0) {
      const minFloor = roundPriceNice(listedPrice * 0.65);
      const nextStep = lastSellerCounter
        ? Math.max(minFloor, roundPriceNice(lastSellerCounter * 0.9))
        : roundPriceNice(listedPrice * 0.78);
      return {
        text: `Je comprends ! Je peux faire un effort supplémentaire jusqu’à ${formatFCFA(nextStep)} FCFA (mon minimum pour ${titleLabel} tourne autour de ${formatFCFA(minFloor)} FCFA). Est-ce que ce prix vous irait ?`,
        scheduleAcceptanceAmount: null,
      };
    }
    return {
      text: `Pas de souci ! Dites-moi ce qui ne vous convient pas concernant ${titleLabel} pour qu’on voie comment s’arranger.`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 9b. Hésitation / réflexion ("je vais réfléchir", "je reviens vers vous", "plus tard")
  if (/\b(?:reflechir|reviens\s+vers|plus\s+tard|peut[\s-]*etre|je\s+vois|je\s+regarde)\b/.test(norm)) {
    return {
      text: `Pas de problème, prenez votre temps pour réfléchir au sujet de ${titleLabel} ! L’annonce reste disponible tant qu’elle n’est pas commandée.`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 9c. Demande de réservation ("garder", "réserver", "mettre de côté")
  if (/\b(?:garder|reserver|mettre\s+de\s+cote)\b/.test(norm)) {
    return {
      text: `Pour bloquer ${titleLabel}, mettons-nous d’accord sur le prix ici et votre proposition sera validée pour passer au paiement !`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 10. L'acheteur accepte / confirme sans redire de chiffre ("ok", "d'accord", "ça marche", "on conclut")
  if (
    /\b(?:d'accord|daccord|ok|ca\s+marche|c'est\s+bon|j'accepte|on\s+fait\s+comme\s+ca|adjuge|vendu|parfait|ca\s+me\s+va|oui|on\s+conclut|va\s+pour\s+ca)\b/.test(
      norm
    )
  ) {
    if (itemType === 'sale' && listedPrice > 0) {
      const minFloor = roundPriceNice(listedPrice * 0.65);
      const validBuyerOffer =
        (buyerLastProposed && buyerLastProposed >= minFloor ? buyerLastProposed : null) ||
        (buyerTxPrice && buyerTxPrice >= minFloor ? buyerTxPrice : null);
      const agreedAmount = lastSellerCounter || validBuyerOffer;

      if (isDemoSeller && agreedAmount && agreedAmount >= minFloor && hadPreviousOfferDiscussion) {
        return {
          text: `Bien reçu ! Votre proposition à ${formatFCFA(agreedAmount)} FCFA pour ${titleLabel} a été envoyée, veuillez patienter un instant.`,
          scheduleAcceptanceAmount: agreedAmount,
        };
      }

      if (hadPreviousOfferDiscussion && !agreedAmount) {
        return {
          text: `D’accord ! Pour conclure sur ${titleLabel} (${formatFCFA(listedPrice)} FCFA), proposez-moi juste un prix à partir de ${formatFCFA(minFloor)} FCFA et je valide.`,
          scheduleAcceptanceAmount: null,
        };
      }

      return {
        text: `Super ! Souhaitez-vous prendre ${titleLabel} à ${formatFCFA(listedPrice)} FCFA ou me proposer un autre prix pour qu’on conclue ?`,
        scheduleAcceptanceAmount: null,
      };
    }

    return {
      text: `Parfait, c’est noté pour ${titleLabel} ! Vous pouvez passer sur le créneau qui vous arrange vers ${cityLabel}.`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 11. Question sur l'état, authenticité, fonctionnement, défauts
  if (
    /\b(?:etat|neuf|neuve|defaut|probleme|marche|fonctionne|garantie|original|vrai|detail|facture|abime|casse|propre)\b/.test(
      norm
    )
  ) {
    return {
      text: `Pour ${titleLabel}, l’état est ${conditionLabel}${cleanDescription ? ` — ${cleanDescription}` : '.'} Vous pourrez bien sûr vérifier l’article sur place vers ${cityLabel} avant de payer !`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 12. Demande de numéro / WhatsApp
  if (/\b(?:numero|telephone|tel|whatsapp|appeler|appel|contact)\b/.test(norm)) {
    return {
      text: `Pour rester en sécurité sur ReUse, mettons-nous d’abord d’accord ici sur le prix et le rendez-vous vers ${cityLabel} pour ${titleLabel}.`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 13. Insistance ou négociation sans montant précis
  if (
    /\b(?:negoci|dernier\s+prix|baisser|reduction|prix|offre|budget|pardon|effort|possible|tu\s+laisses|laisse\s+a)\b/.test(
      norm
    )
  ) {
    if (itemType === 'sale' && listedPrice > 0) {
      const minFloor = roundPriceNice(listedPrice * 0.65);
      const suggested = lastSellerCounter
        ? Math.max(minFloor, roundPriceNice(lastSellerCounter * 0.92))
        : roundPriceNice(listedPrice * 0.8);
      return {
        text: `Oui, on peut négocier ${titleLabel} (affiché à ${formatFCFA(listedPrice)} FCFA) ! Je peux descendre autour de ${formatFCFA(suggested)} FCFA. Est-ce que ça vous irait ?`,
        scheduleAcceptanceAmount: null,
      };
    }
    return {
      text: `Oui, c’est possible ! Dites-moi ce que vous proposez pour ${titleLabel} (jour de passage vers ${cityLabel} ou échange) afin qu’on avance.`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 14. Échange
  if (itemType === 'exchange' || /\b(?:echange|troquer|troc|echanger)\b/.test(norm)) {
    if (itemType === 'sale') {
      return {
        text: `${titleLabel} est en vente à ${formatFCFA(listedPrice)} FCFA, mais décrivez ou envoyez une photo de ce que vous proposez en échange au cas où ça m’intéresserait !`,
        scheduleAcceptanceAmount: null,
      };
    }
    return {
      text: `Oui, l’échange m’intéresse ! Décrivez-moi votre article ou envoyez une photo avec le bouton image ci-dessous pour ${titleLabel}.`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 15. Don gratuit
  if (itemType === 'gift') {
    return {
      text: `Oui, ${titleLabel} est bien un don gratuit vers ${cityLabel}. Quel jour souhaitez-vous passer le récupérer ?`,
      scheduleAcceptanceAmount: null,
    };
  }
  if (/\b(?:gratuit|gratuite|cadeau|don)\b/.test(norm)) {
    return {
      text: `${titleLabel} est bien une vente à ${formatFCFA(listedPrice)} FCFA (pas un don), mais on peut négocier un peu le prix ! Quel montant proposez-vous ?`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 16. Disponibilité
  if (/\b(?:disponible|dispo|encore\s+la|toujours)\b/.test(norm)) {
    return {
      text: `Oui, ${titleLabel} est toujours disponible vers ${cityLabel} ! Souhaitez-vous faire une proposition ou convenir d’un rendez-vous ?`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 17. Remerciements / clôture
  if (/\b(?:merci|remercie|super|top|nickel|a\s+bientot|au\s+revoir)\b/.test(norm)) {
    return {
      text: `Avec plaisir ! N’hésitez pas si vous avez d’autres questions sur ${titleLabel} ou pour confirmer notre accord.`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 18. Salutation simple
  if (/\b(?:bonjour|salut|bonsoir|coucou|cc|slt|hello)\b/.test(norm)) {
    return {
      text: `Bonjour ! Oui, ${titleLabel}${itemType === 'sale' && listedPrice > 0 ? ` (${formatFCFA(listedPrice)} FCFA)` : ''} est disponible vers ${cityLabel}. Posez votre question, demandez un rendez-vous ou proposez un prix !`,
      scheduleAcceptanceAmount: null,
    };
  }

  // 19. Fallback naturel
  return {
    text: `Bien noté pour « ${text} » au sujet de ${titleLabel} ! Dites-moi quel prix vous proposez ou si vous souhaitez passer voir l’article vers ${cityLabel}.`,
    scheduleAcceptanceAmount: null,
  };
}

const pendingConvLookups = new Map();

/**
 * POST /api/messages/conversations
 * Ouvre ou récupère une conversation existante avec un autre utilisateur (protégé contre les doubles clics/StrictMode).
 */
export async function startOrGetConversation(req, res, next) {
  try {
    const parsed = startConvSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new AppError('Destinataire invalide.', 400));
    }

    const { recipientId, itemId } = parsed.data;
    if (recipientId === req.user.id) {
      return next(new AppError('Tu ne peux pas démarrer une conversation avec toi-même.', 400));
    }

    const [users] = await pool.query(
      'SELECT id FROM users WHERE id = ? AND is_active = 1 LIMIT 1',
      [recipientId]
    );
    if (users.length === 0) {
      return next(new AppError('Destinataire introuvable.', 404));
    }

    const [u1, u2] = [Math.min(req.user.id, recipientId), Math.max(req.user.id, recipientId)];
    const lockKey = `${u1}:${u2}:${itemId || 'null'}`;

    if (pendingConvLookups.has(lockKey)) {
      const shared = await pendingConvLookups.get(lockKey);
      return res.json({ success: true, conversationId: shared.conversationId });
    }

    const lookupPromise = (async () => {
      const [existing] = await pool.query(
        itemId
          ? 'SELECT id FROM conversations WHERE user1_id = ? AND user2_id = ? AND item_id = ? ORDER BY id ASC LIMIT 1'
          : 'SELECT id FROM conversations WHERE user1_id = ? AND user2_id = ? AND item_id IS NULL ORDER BY id ASC LIMIT 1',
        itemId ? [u1, u2, itemId] : [u1, u2]
      );

      if (existing.length > 0) {
        return { conversationId: existing[0].id, created: false };
      }

      const [created] = await pool.query(
        `INSERT INTO conversations (item_id, user1_id, user2_id)
         VALUES (?, ?, ?)`,
        [itemId || null, u1, u2]
      );
      return { conversationId: created.insertId, created: true };
    })();

    pendingConvLookups.set(lockKey, lookupPromise);
    try {
      const outcome = await lookupPromise;
      res.status(outcome.created ? 201 : 200).json({
        success: true,
        conversationId: outcome.conversationId,
      });
    } finally {
      pendingConvLookups.delete(lockKey);
    }
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/messages/conversations
 * Liste toutes les conversations de l'utilisateur avec le dernier message et les non-lus.
 */
export async function listConversations(req, res, next) {
  try {
    const userId = req.user.id;
    const [rows] = await pool.query(
      `SELECT c.id, c.item_id, c.last_message_at,
              i.title AS item_title, i.price AS item_price, i.transaction_type AS item_type,
              i.user_id AS item_owner_id, i.status AS item_status,
              (SELECT image_url FROM item_images WHERE item_id = i.id ORDER BY is_primary DESC, display_order ASC LIMIT 1) AS item_image,
              partner.id AS partner_id, partner.name AS partner_name, partner.email AS partner_email, partner.avatar_url AS partner_avatar,
              (SELECT COALESCE(NULLIF(m.content, ''), IF(m.image_url IS NOT NULL, 'Photo envoyée', '')) FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message,
              (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.sender_id != ? AND m.is_read = 0) AS unread_count
       FROM conversations c
       LEFT JOIN items i ON i.id = c.item_id
       JOIN users partner ON partner.id = CASE WHEN c.user1_id = ? THEN c.user2_id ELSE c.user1_id END
       WHERE c.user1_id = ? OR c.user2_id = ?
       ORDER BY c.last_message_at DESC, c.id DESC`,
      [userId, userId, userId, userId]
    );

    res.json({
      success: true,
      conversations: rows.map(({ partner_email, ...r }) => ({
        ...r,
        is_demo_partner: isDemoAccountEmail(partner_email),
        item_price: r.item_price !== null ? Number(r.item_price) : null,
        unread_count: Number(r.unread_count),
      })),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Pour l'environnement serverless (Vercel), finalise une offre en attente dont le vendeur démo
 * a déjà répondu « veuillez patienter » il y a >= 9 secondes.
 */
export async function finalizeDueAcceptancesForUser(userId) {
  try {
    const [pendingRows] = await pool.query(
      `SELECT t.id AS tx_id, t.item_id, t.buyer_id, t.seller_id, t.proposed_price,
              i.title AS item_title, i.status AS item_status,
              s.name AS seller_name, s.email AS seller_email,
              c.id AS conv_id
       FROM transactions t
       JOIN items i ON i.id = t.item_id
       JOIN users s ON s.id = t.seller_id
       JOIN conversations c ON c.item_id = t.item_id
         AND ((c.user1_id = t.buyer_id AND c.user2_id = t.seller_id) OR (c.user1_id = t.seller_id AND c.user2_id = t.buyer_id))
       WHERE t.buyer_id = ? AND t.status = 'pending' AND i.status = 'available'`,
      [userId]
    );

    for (const row of pendingRows) {
      if (!isDemoAccountEmail(row.seller_email)) continue;

      const [[lastBot]] = await pool.query(
        `SELECT content, TIMESTAMPDIFF(SECOND, created_at, NOW()) AS age_sec
         FROM messages
         WHERE conversation_id = ? AND is_assistant = 1
         ORDER BY id DESC LIMIT 1`,
        [row.conv_id]
      );

      if (!lastBot || !/veuillez patienter/i.test(lastBot.content || '') || Number(lastBot.age_sec) < 9) {
        continue;
      }

      const [upd] = await pool.query(
        "UPDATE transactions SET status = 'accepted' WHERE id = ? AND status = 'pending'",
        [row.tx_id]
      );
      if (upd.affectedRows === 0) continue;

      const acceptedMsg = `Parfait, votre offre de ${formatFCFA(row.proposed_price)} FCFA pour « ${row.item_title} » est acceptée ! Vous allez être redirigé vers la page de paiement pour finaliser.`;
      await pool.query(
        'INSERT INTO messages (conversation_id, sender_id, content, is_assistant) VALUES (?, ?, ?, 1)',
        [row.conv_id, row.seller_id, acceptedMsg]
      );
      await pool.query('UPDATE conversations SET last_message_at = NOW() WHERE id = ?', [
        row.conv_id,
      ]);
      await pool.query(
        `INSERT INTO notifications (user_id, type, title, content, link)
         VALUES (?, 'transaction', ?, ?, ?)`,
        [
          row.buyer_id,
          `Offre acceptée (${row.seller_name})`,
          acceptedMsg.slice(0, 120),
          `/checkout/${row.tx_id}`,
        ]
      );
    }
  } catch {
    // Non bloquant
  }
}

/**
 * GET /api/messages/conversations/:id
 * Récupère les messages d'une conversation, marque les messages reçus comme lus,
 * et renvoie aussi l'éventuelle négociation en cours sur l'article lié.
 */
export async function getConversationMessages(req, res, next) {
  try {
    const convId = Number(req.params.id);
    if (!Number.isInteger(convId) || convId <= 0) {
      return next(new AppError('Conversation invalide.', 400));
    }

    const [convs] = await pool.query(
      'SELECT * FROM conversations WHERE id = ? AND (user1_id = ? OR user2_id = ?) LIMIT 1',
      [convId, req.user.id, req.user.id]
    );
    if (convs.length === 0) {
      return next(new AppError('Conversation introuvable.', 404));
    }

    const conv = convs[0];

    await finalizeDueAcceptancesForUser(req.user.id);

    await pool.query(
      'UPDATE messages SET is_read = 1 WHERE conversation_id = ? AND sender_id != ? AND is_read = 0',
      [convId, req.user.id]
    );

    const [messages] = await pool.query(
      `SELECT m.id, m.conversation_id, m.sender_id, m.content, m.image_url, m.is_assistant, m.is_read, m.created_at,
              u.name AS sender_name, u.avatar_url AS sender_avatar
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id = ?
       ORDER BY m.created_at ASC, m.id ASC`,
      [convId]
    );

    let activeTransaction = null;
    if (conv.item_id) {
      const otherId = conv.user1_id === req.user.id ? conv.user2_id : conv.user1_id;
      const [txRows] = await pool.query(
        `SELECT id, type, proposed_price, status, exchange_description, buyer_id, seller_id, updated_at
         FROM transactions
         WHERE item_id = ?
           AND ((buyer_id = ? AND seller_id = ?) OR (buyer_id = ? AND seller_id = ?))
         ORDER BY updated_at DESC, id DESC
         LIMIT 1`,
        [conv.item_id, req.user.id, otherId, otherId, req.user.id]
      );
      if (txRows.length > 0) {
        activeTransaction = {
          ...txRows[0],
          proposed_price:
            txRows[0].proposed_price !== null ? Number(txRows[0].proposed_price) : null,
        };
      }
    }

    res.json({
      success: true,
      messages: messages.map((m) => ({
        ...m,
        is_assistant: Boolean(m.is_assistant),
      })),
      activeTransaction,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/messages/conversations/:id
 * Envoie un message texte et/ou une photo, diffuse via Socket.IO,
 * et déclenche l'Assistant Vendeur automatique quand un acheteur contacte/négocie un article.
 */
export async function sendMessage(req, res, next) {
  try {
    const convId = Number(req.params.id);
    if (!Number.isInteger(convId) || convId <= 0) {
      return next(new AppError('Conversation invalide.', 400));
    }

    const parsed = sendMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new AppError(parsed.error.issues?.[0]?.message || 'Message invalide.', 400));
    }

    const content = parsed.data.content || '';
    const assistantEnabled = parsed.data.assistant_enabled;
    const hasFile = Boolean(req.file);

    if (!content && !hasFile) {
      return next(new AppError('Écris un message ou joins une photo.', 400));
    }

    const [convs] = await pool.query(
      `SELECT c.*, i.title AS item_title, i.description AS item_description,
              i.transaction_type AS item_type, i.price AS item_price,
              i.user_id AS item_owner_id, i.status AS item_status,
              i.city AS item_city, i.item_condition AS item_condition,
              cat.name AS category_name
       FROM conversations c
       LEFT JOIN items i ON i.id = c.item_id
       LEFT JOIN categories cat ON cat.id = i.category_id
       WHERE c.id = ? AND (c.user1_id = ? OR c.user2_id = ?)
       LIMIT 1`,
      [convId, req.user.id, req.user.id]
    );
    if (convs.length === 0) {
      return next(new AppError('Conversation introuvable.', 404));
    }

    const conv = convs[0];
    const recipientId = conv.user1_id === req.user.id ? conv.user2_id : conv.user1_id;

    let imageUrl = null;
    if (hasFile) {
      const uploaded = await saveUploadedImage(req.file, 'messages');
      imageUrl = uploaded.url;
    }

    const [insertRes] = await pool.query(
      'INSERT INTO messages (conversation_id, sender_id, content, image_url, is_assistant) VALUES (?, ?, ?, ?, 0)',
      [convId, req.user.id, content || null, imageUrl]
    );

    await pool.query('UPDATE conversations SET last_message_at = NOW() WHERE id = ?', [convId]);

    const newMessage = {
      id: insertRes.insertId,
      conversation_id: convId,
      sender_id: req.user.id,
      sender_name: req.user.name,
      sender_avatar: req.user.avatar_url,
      content: content || '',
      image_url: imageUrl,
      is_assistant: false,
      is_read: 0,
      created_at: new Date().toISOString(),
    };

    const previewText = content ? content.slice(0, 120) : 'A envoyé une photo';

    const [notifRes] = await pool.query(
      `INSERT INTO notifications (user_id, type, title, content, link)
       VALUES (?, 'message', ?, ?, ?)`,
      [
        recipientId,
        `Nouveau message de ${req.user.name}`,
        previewText,
        `/messages?conversationId=${convId}`,
      ]
    );

    const io = req.app.get('io');
    if (io) {
      io.to(`conversation:${convId}`).emit('message:new', newMessage);
      io.to(`user:${recipientId}`).emit('message:notify', {
        conversationId: convId,
        message: newMessage,
      });
      io.to(`user:${recipientId}`).emit('notification:new', {
        id: notifRes.insertId,
        type: 'message',
        title: `Nouveau message de ${req.user.name}`,
        content: previewText,
        link: `/messages?conversationId=${convId}`,
        is_read: 0,
        created_at: new Date().toISOString(),
      });
    }

    // Récupère le destinataire pour déterminer si l'Assistant Vendeur doit répondre automatiquement
    const [recipientRows] = await pool.query(
      'SELECT id, name, email, avatar_url FROM users WHERE id = ? LIMIT 1',
      [recipientId]
    );
    const recipient = recipientRows[0];

    const isDemoRecipient = Boolean(recipient && isDemoAccountEmail(recipient.email));
    // L'assistant répond dès qu'un acheteur contacte/négocie le vendeur d'une annonce (ou un compte démo)
    const isBuyerContactingPublisher = Boolean(
      conv.item_id && conv.item_owner_id && conv.item_owner_id === recipientId
    );
    const shouldTriggerAssistant = Boolean(
      assistantEnabled && recipient && (isBuyerContactingPublisher || isDemoRecipient)
    );

    if (shouldTriggerAssistant) {
      const [historyRows] = await pool.query(
        `SELECT sender_id, content, is_assistant
         FROM messages
         WHERE conversation_id = ? AND id < ?
         ORDER BY id DESC
         LIMIT 8`,
        [convId, insertRes.insertId]
      );

      let buyerTxStatus = null;
      let buyerTxPrice = null;
      if (conv.item_id) {
        const [buyerTxRows] = await pool.query(
          `SELECT status, proposed_price FROM transactions
           WHERE item_id = ? AND buyer_id = ? AND seller_id = ?
           ORDER BY id DESC LIMIT 1`,
          [conv.item_id, req.user.id, recipientId]
        );
        buyerTxStatus = buyerTxRows[0]?.status || null;
        buyerTxPrice =
          buyerTxRows[0]?.proposed_price !== null && buyerTxRows[0]?.proposed_price !== undefined
            ? Number(buyerTxRows[0].proposed_price)
            : null;
      }

      const pendingAcceptanceActive = pendingAcceptanceTimers.get(convId) || null;

      // Si l'acheteur annule explicitement en cours de validation, annule le minuteur de 30s
      if (
        pendingAcceptanceActive &&
        /\b(?:annuler|je\s+laisse|laisser\s+tomber|pas\s+interesse|plus\s+interesse)\b/.test(
          normalizeForMatch(content)
        )
      ) {
        clearTimeout(pendingAcceptanceActive.timer);
        pendingAcceptanceTimers.delete(convId);
      }

      const { text: replyContent, scheduleAcceptanceAmount } = buildSellerAssistantReply({
        userText: content,
        hasImage: Boolean(imageUrl),
        sellerName: recipient.name,
        itemTitle: conv.item_title,
        itemDescription: conv.item_description,
        categoryName: conv.category_name,
        itemType: conv.item_type,
        itemPrice: conv.item_price,
        itemCity: conv.item_city,
        itemCondition: conv.item_condition,
        itemStatus: conv.item_status,
        buyerTxStatus,
        buyerTxPrice,
        pendingAcceptanceActive,
        isDemoSeller: isDemoRecipient,
        history: historyRows.reverse(),
        buyerId: req.user.id,
      });

      const emitSellerAssistantTurn = async ({ msgText, notifType = 'message', notifTitle, notifLink }) => {
        const [replyInsert] = await pool.query(
          'INSERT INTO messages (conversation_id, sender_id, content, is_assistant) VALUES (?, ?, ?, 1)',
          [convId, recipient.id, msgText]
        );
        await pool.query('UPDATE conversations SET last_message_at = NOW() WHERE id = ?', [convId]);

        const assistantMessage = {
          id: replyInsert.insertId,
          conversation_id: convId,
          sender_id: recipient.id,
          sender_name: recipient.name,
          sender_avatar: recipient.avatar_url,
          content: msgText,
          image_url: null,
          is_assistant: true,
          is_read: 0,
          created_at: new Date().toISOString(),
        };

        const [assistantNotif] = await pool.query(
          `INSERT INTO notifications (user_id, type, title, content, link)
           VALUES (?, ?, ?, ?, ?)`,
          [
            req.user.id,
            notifType,
            notifTitle || `${recipient.name}`,
            msgText.slice(0, 120),
            notifLink || `/messages?conversationId=${convId}`,
          ]
        );

        if (io) {
          io.to(`conversation:${convId}`).emit('message:new', assistantMessage);
          io.to(`user:${req.user.id}`).emit('message:notify', {
            conversationId: convId,
            message: assistantMessage,
          });
          io.to(`user:${req.user.id}`).emit('notification:new', {
            id: assistantNotif.insertId,
            type: notifType,
            title: notifTitle || `${recipient.name}`,
            content: msgText.slice(0, 120),
            link: notifLink || `/messages?conversationId=${convId}`,
            is_read: 0,
            created_at: new Date().toISOString(),
          });
        }
      };

      const runAssistantReply = async () => {
        try {
          await emitSellerAssistantTurn({
            msgText: replyContent,
            notifType: 'message',
            notifTitle: `Réponse de ${recipient.name}`,
            notifLink: `/messages?conversationId=${convId}`,
          });
        } catch {
          // Silencieux en arrière-plan
        }
      };

      // En serverless (Vercel), il faut écrire la réponse vendeur avant la fin de la requête HTTP
      if (process.env.VERCEL) {
        await new Promise((r) => setTimeout(r, 700));
        await runAssistantReply();
      } else {
        setTimeout(runAssistantReply, 1100);
      }

      // Si les deux parties viennent de tomber d'accord en fin de négociation -> validation après 10 secondes
      if (
        isDemoRecipient &&
        conv.item_id &&
        conv.item_type === 'sale' &&
        scheduleAcceptanceAmount !== null
      ) {
        if (process.env.VERCEL) {
          // Crée ou met à jour l'offre en 'pending' immédiatement pour que le polling la valide à t >= 10s
          const [existingTx] = await pool.query(
            `SELECT id, status FROM transactions
             WHERE item_id = ? AND buyer_id = ? AND seller_id = ? AND status IN ('pending', 'accepted')
             ORDER BY id DESC LIMIT 1`,
            [conv.item_id, req.user.id, recipient.id]
          );
          if (existingTx.length > 0 && existingTx[0].status === 'pending') {
            await pool.query(
              `UPDATE transactions SET type = 'offer', proposed_price = ?, updated_at = NOW() WHERE id = ?`,
              [scheduleAcceptanceAmount, existingTx[0].id]
            );
          } else if (existingTx.length === 0) {
            await pool.query(
              `INSERT INTO transactions (item_id, buyer_id, seller_id, type, proposed_price, message, status)
               VALUES (?, ?, ?, 'offer', ?, 'Accord en cours de validation en messagerie.', 'pending')`,
              [conv.item_id, req.user.id, recipient.id, scheduleAcceptanceAmount]
            );
          }
        } else {
          if (pendingAcceptanceTimers.has(convId)) {
            clearTimeout(pendingAcceptanceTimers.get(convId).timer);
          }

          const acceptTimer = setTimeout(async () => {
          pendingAcceptanceTimers.delete(convId);
          try {
            const [itemNow] = await pool.query('SELECT status FROM items WHERE id = ? LIMIT 1', [
              conv.item_id,
            ]);
            if (!itemNow.length || itemNow[0].status !== 'available') {
              return;
            }

            const [existingTx] = await pool.query(
              `SELECT id, status FROM transactions
               WHERE item_id = ? AND buyer_id = ? AND seller_id = ? AND status IN ('pending', 'accepted')
               ORDER BY id DESC LIMIT 1`,
              [conv.item_id, req.user.id, recipient.id]
            );

            let acceptedTxId = existingTx[0]?.id || null;
            if (existingTx.length > 0 && existingTx[0].status === 'pending') {
              await pool.query(
                `UPDATE transactions SET type = 'offer', proposed_price = ?, status = 'accepted' WHERE id = ?`,
                [scheduleAcceptanceAmount, existingTx[0].id]
              );
            } else if (existingTx.length === 0) {
              const [createdTx] = await pool.query(
                `INSERT INTO transactions (item_id, buyer_id, seller_id, type, proposed_price, message, status)
                 VALUES (?, ?, ?, 'offer', ?, 'Accord conclu après négociation en messagerie.', 'accepted')`,
                [conv.item_id, req.user.id, recipient.id, scheduleAcceptanceAmount]
              );
              acceptedTxId = createdTx.insertId;
            }

            const acceptedMsgText = `Parfait, votre offre de ${formatFCFA(scheduleAcceptanceAmount)} FCFA pour « ${conv.item_title} » est acceptée ! Vous allez être redirigé vers la page de paiement pour finaliser.`;

            await emitSellerAssistantTurn({
              msgText: acceptedMsgText,
              notifType: 'transaction',
              notifTitle: `Offre acceptée (${recipient.name})`,
              notifLink: acceptedTxId ? `/checkout/${acceptedTxId}` : `/messages?conversationId=${convId}`,
            });

            if (io) {
              const payload = {
                conversationId: convId,
                transactionId: acceptedTxId,
                status: 'accepted',
              };
              io.to(`conversation:${convId}`).emit('transaction:updated', payload);
              io.to(`user:${req.user.id}`).emit('transaction:updated', payload);
              io.to(`user:${recipient.id}`).emit('transaction:updated', payload);
            }
          } catch {
            // Silencieux en arrière-plan
          }
        }, NEGOTIATION_CONCLUSION_DELAY_MS);

        pendingAcceptanceTimers.set(convId, {
          timer: acceptTimer,
          amount: scheduleAcceptanceAmount,
        });
        }
      }
    }

    res.status(201).json({
      success: true,
      message: newMessage,
      assistantWillReply: shouldTriggerAssistant,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/messages/conversations/:id/messages/:messageId
 * Supprime un message envoyé par l'utilisateur connecté (et son éventuelle image).
 */
export async function deleteMessage(req, res, next) {
  try {
    const convId = Number(req.params.id);
    const messageId = Number(req.params.messageId);
    if (!Number.isInteger(convId) || convId <= 0 || !Number.isInteger(messageId) || messageId <= 0) {
      return next(new AppError('Identifiant de message ou conversation invalide.', 400));
    }

    const [rows] = await pool.query(
      `SELECT m.id, m.sender_id, m.image_url, m.is_assistant
       FROM messages m
       JOIN conversations c ON c.id = m.conversation_id
       WHERE m.id = ? AND m.conversation_id = ? AND (c.user1_id = ? OR c.user2_id = ?)
       LIMIT 1`,
      [messageId, convId, req.user.id, req.user.id]
    );

    if (rows.length === 0) {
      return next(new AppError('Message introuvable.', 404));
    }

    const msg = rows[0];
    if (msg.sender_id !== req.user.id || Boolean(msg.is_assistant)) {
      return next(new AppError('Tu ne peux supprimer que tes propres messages.', 403));
    }

    await pool.query('DELETE FROM messages WHERE id = ?', [messageId]);

    if (msg.image_url) {
      await deleteUploadedImage(msg.image_url, null);
    }

    const io = req.app.get('io');
    if (io) {
      io.to(`conversation:${convId}`).emit('message:deleted', {
        conversationId: convId,
        messageId,
      });
    }

    res.json({
      success: true,
      message: 'Message supprimé.',
      messageId,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/messages/conversations/:id
 * Supprime une conversation complète (messages + pièces jointes) pour les participants.
 */
export async function deleteConversation(req, res, next) {
  try {
    const convId = Number(req.params.id);
    if (!Number.isInteger(convId) || convId <= 0) {
      return next(new AppError('Conversation invalide.', 400));
    }

    const [convs] = await pool.query(
      'SELECT id FROM conversations WHERE id = ? AND (user1_id = ? OR user2_id = ?) LIMIT 1',
      [convId, req.user.id, req.user.id]
    );
    if (convs.length === 0) {
      return next(new AppError('Conversation introuvable.', 404));
    }

    const [images] = await pool.query(
      'SELECT image_url FROM messages WHERE conversation_id = ? AND image_url IS NOT NULL',
      [convId]
    );

    await pool.query('DELETE FROM conversations WHERE id = ?', [convId]);

    for (const img of images) {
      await deleteUploadedImage(img.image_url, null);
    }

    res.json({
      success: true,
      message: 'Conversation supprimée.',
      conversationId: convId,
    });
  } catch (error) {
    next(error);
  }
}
