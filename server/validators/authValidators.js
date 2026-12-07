import { z } from 'zod';

export const registerSchema = z.object({
  name: z
    .string({ required_error: 'Le nom est requis' })
    .trim()
    .min(2, 'Le nom doit contenir au moins 2 caractères')
    .max(100, 'Le nom ne doit pas dépasser 100 caractères'),
  email: z
    .string({ required_error: 'L’adresse email est requise' })
    .trim()
    .email('Adresse email invalide')
    .max(150),
  password: z
    .string({ required_error: 'Le mot de passe est requis' })
    .min(8, 'Le mot de passe doit contenir au moins 8 caractères')
    .max(100),
  city: z.string().trim().max(100).optional().or(z.literal('')),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Adresse email invalide'),
  password: z.string().min(1, 'Le mot de passe est requis'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Adresse email invalide'),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Jeton invalide'),
  password: z
    .string()
    .min(8, 'Le nouveau mot de passe doit contenir au moins 8 caractères')
    .max(100),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Minimum 2 caractères').max(100),
  bio: z.string().trim().max(500, 'Maximum 500 caractères').optional().nullable(),
  phone: z.string().trim().max(30, 'Numéro trop long').optional().nullable(),
  city: z.string().trim().max(100).optional().nullable(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Mot de passe actuel requis'),
  newPassword: z
    .string()
    .min(8, 'Le nouveau mot de passe doit contenir au moins 8 caractères')
    .max(100),
});
