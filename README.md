# ReUse — Plateforme de réutilisation et de seconde main

> *« Donnez une seconde vie à vos objets. »*

**ReUse** est une marketplace web collaborative dédiée à l’économie circulaire permettant aux utilisateurs de **vendre**, **donner gratuitement** ou **échanger** des objets localement, avec négociation d’offres, messagerie temps réel et cartographie interactive.

---

## Stack technique

* **Frontend** : React 18, Vite, Tailwind CSS, React Router, Lucide React, Leaflet & OpenStreetMap, Socket.IO Client, Axios.
* **Backend** : Node.js, Express.js, Socket.IO, JWT (`jsonwebtoken`), `bcryptjs`, `zod`, `helmet`, `multer`, Cloudinary SDK.
* **Base de données** : MySQL (`mysql2/promise` avec pool de connexions et requêtes préparées).

---

## Démarrage rapide en local

### 1. Base de données MySQL
1. Démarre MySQL (XAMPP, Laragon ou MySQL Server).
2. Importe [server/database/schema.sql](server/database/schema.sql) dans MySQL pour créer `reuse_db` et ses 11 tables.
3. Configure [server/.env](server/.env) à partir de [server/.env.example](server/.env.example) (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`, et clés Cloudinary optionnelles).

### 2. Installation & Seed de démonstration
```powershell
cd server
npm.cmd install
npm.cmd run seed
```

```powershell
cd client
npm.cmd install
```

### 3. Lancement des serveurs
Terminal 1 (API + Socket.IO sur le port `5000`) :
```powershell
cd server
npm.cmd run dev
```

Terminal 2 (Application React sur le port `5173`) :
```powershell
cd client
npm.cmd run dev
```

---

## Comptes de démonstration (`npm.cmd run seed`)

Mot de passe commun : `Password123!`

| Rôle | Email | Usage |
|---|---|---|
| Utilisateur | `awa.demo@reuse.ci` | Vendeuse / Donatrice |
| Utilisateur | `koffi.demo@reuse.ci` | Acheteur / Échangeur |
| Administrateur | `admin@reuse.ci` | Tableau de bord `/admin` |

---

## Les 14 pages de l’application

1. **Accueil** (`/`) — Vitrine, recherche rapide, 11 catégories illustrées, articles récents et populaires.
2. **Marketplace** (`/marketplace`) — Catalogue, recherche debouncée, filtres multicritères, tri, géolocalisation GPS et bascule Grille / Carte Leaflet.
3. **Détails d’un article** (`/items/:id`) — Galerie photos, carte locale, profil vendeur, achat / négociation / don / échange, chat vendeur, signalement.
4. **Inscription** (`/register`)
5. **Connexion** (`/login`) & **Récupération mot de passe** (`/forgot-password`, `/reset-password`)
6. **Publication / Édition d’annonce** (`/publish`, `/items/:id/edit`) — 1 à 5 photos + pointage OpenStreetMap.
7. **Profil utilisateur** (`/profile`, `/users/:id`) — Statistiques, avis reçus et signalement.
8. **Mes annonces** (`/my-listings`) — Gestion de disponibilité (`Disponible`, `Réservé`, `Terminé`, `Archivé`), édition et suppression.
9. **Favoris** (`/favorites`)
10. **Messagerie instantanée** (`/messages`) — Discussions Socket.IO + négociation directe dans le chat.
11. **Notifications** (`/notifications`) — Alertes temps réel et marquage lu/non lu.
12. **Mes transactions & négociations** (`/transactions`) — Suivi des demandes reçues/envoyées, acceptation/refus, confirmation de remise et avis post-transaction.
13. **Tableau de bord administrateur** (`/admin`) — Statistiques globales, modération des signalements, gestion utilisateurs, annonces et catégories.
14. **Paramètres** (`/settings`) — Mise à jour profil, photo de profil et mot de passe.
