import { z } from 'zod';

export const TRANSACTION_TYPES = ['sale', 'gift', 'exchange'];
export const ITEM_CONDITIONS = ['new', 'like_new', 'good', 'fair'];
export const ITEM_STATUSES = ['available', 'reserved', 'completed', 'archived'];

const optionalCoord = (min, max) =>
  z.preprocess(
    (val) => (val === '' || val === null || val === undefined ? null : Number(val)),
    z.number().min(min).max(max).nullable()
  );

export const createItemSchema = z
  .object({
    title: z
      .string({ required_error: 'Le titre est requis' })
      .trim()
      .min(3, 'Le titre doit contenir au moins 3 caractères')
      .max(150, 'Le titre ne doit pas dépasser 150 caractères'),
    description: z
      .string({ required_error: 'La description est requise' })
      .trim()
      .min(10, 'Décris un peu plus ton objet (10 caractères minimum)')
      .max(3000, 'Description trop longue (3000 caractères max)'),
    category_id: z.coerce.number().int().positive('Catégorie invalide'),
    transaction_type: z.enum(TRANSACTION_TYPES, {
      errorMap: () => ({ message: 'Type d’annonce invalide (vente, don ou échange)' }),
    }),
    price: z.coerce.number().min(0, 'Le prix ne peut pas être négatif').default(0),
    item_condition: z.enum(ITEM_CONDITIONS, {
      errorMap: () => ({ message: 'État de l’objet invalide' }),
    }),
    city: z
      .string({ required_error: 'La localisation (ville/commune) est requise' })
      .trim()
      .min(2, 'Précise ta ville ou commune')
      .max(100),
    latitude: optionalCoord(-90, 90),
    longitude: optionalCoord(-180, 180),
  })
  .superRefine((data, ctx) => {
    if (data.transaction_type === 'sale' && data.price <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['price'],
        message: 'Indique un prix supérieur à 0 pour une vente.',
      });
    }
  });

export const updateItemStatusSchema = z.object({
  status: z.enum(ITEM_STATUSES, {
    errorMap: () => ({ message: 'Statut invalide' }),
  }),
});
