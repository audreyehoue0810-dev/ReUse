import { z } from 'zod';

export const createTransactionSchema = z
  .object({
    item_id: z.coerce.number().int().positive('Article invalide'),
    type: z.enum(['buy', 'offer', 'gift_request', 'exchange'], {
      errorMap: () => ({ message: 'Type de transaction invalide' }),
    }),
    proposed_price: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
      z.number().positive('Le montant proposé doit être supérieur à 0').nullable()
    ),
    exchange_item_id: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
      z.number().int().positive().nullable()
    ),
    exchange_description: z.string().trim().max(500).optional().nullable(),
    message: z.string().trim().max(500).optional().nullable(),
    source: z.enum(['item_page', 'chat']).optional().default('item_page'),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'offer' && !data.proposed_price) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['proposed_price'],
        message: 'Indique le prix que tu proposes pour cette négociation.',
      });
    }
    if (data.type === 'exchange' && !data.exchange_item_id && !data.exchange_description) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['exchange_description'],
        message: 'Sélectionne l’un de tes articles ou décris l’objet proposé en échange.',
      });
    }
  });

export const respondTransactionSchema = z.object({
  decision: z.enum(['accepted', 'rejected'], {
    errorMap: () => ({ message: 'Décision invalide' }),
  }),
});

export const createReviewSchema = z.object({
  transaction_id: z.coerce.number().int().positive(),
  rating: z.coerce.number().int().min(1, 'Note entre 1 et 5').max(5, 'Note entre 1 et 5'),
  comment: z.string().trim().max(500).optional().nullable(),
});
