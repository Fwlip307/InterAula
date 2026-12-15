import { z } from 'zod';
import {DUOC_INSTITUTION_NAME} from '../data/communityCatalog.js';

export const accessibilityPreferencesSchema = z
  .object({
    themeMode: z.enum(['light', 'dark', 'calm']).optional(),
    darkMode: z.boolean().optional(),
    calmMode: z.boolean().optional(),
    calmTone: z.enum(['sage', 'sand', 'dusk']).optional(),
    fontSize: z.enum(['normal', 'large', 'xlarge']).optional(),
    contrast: z.enum(['standard', 'high']).optional(),
    reduceMotion: z.boolean().optional(),
    spacing: z.enum(['standard', 'spacious']).optional(),
    untimedQuizzes: z.boolean().optional(),
    quietNotifications: z.boolean().optional(),
    emailTutoring: z.boolean().optional(),
    emailClassReminders: z.boolean().optional(),
    emailProjects: z.boolean().optional(),
    warmFilter: z.boolean().optional(),
    easyReadingFont: z.boolean().optional(),
    readingRuler: z.boolean().optional(),
    readingRulerIntensity: z.enum(['soft', 'medium', 'strong']).optional(),
    disableFlashing: z.boolean().optional(),
    literalLanguage: z.boolean().optional(),
    visualOnboardingCompleted: z.boolean().optional(),
  })
  .strict();

const PRESET_AVATAR_PATTERN = /^\/avatars\/preset-[1-5]\.svg$/;
const DATA_IMAGE_PATTERN = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

const avatarUrlSchema = z
  .string()
  .trim()
  .max(360_000, 'La imagen de perfil es demasiado grande. Usa una foto más liviana.')
  .refine(
    (val) =>
      val === '' ||
      PRESET_AVATAR_PATTERN.test(val) ||
      DATA_IMAGE_PATTERN.test(val) ||
      /^https:\/\/[^\s]+$/i.test(val),
    'Formato de foto de perfil no permitido.'
  )
  .transform((val) => (val === '' ? null : val))
  .nullable()
  .optional();

export const updateProfileSchema = z
  .object({
    first_name: z.string().trim().max(60, 'El nombre no puede exceder 60 caracteres').nullable().optional(),
    last_name: z.string().trim().max(60, 'El apellido no puede exceder 60 caracteres').nullable().optional(),
    display_name: z.string().trim().max(80, 'El nombre público no puede exceder 80 caracteres').nullable().optional(),
    avatar_url: avatarUrlSchema,
    institution: z.literal(DUOC_INSTITUTION_NAME, {error:'La institución está bloqueada en Duoc UC y no se puede modificar.'}).optional(),
    career: z.string().trim().max(120, 'La carrera no puede exceder 120 caracteres').nullable().optional(),
    bio: z.string().trim().max(1000, 'La biografía no puede exceder 1000 caracteres').nullable().optional(),
    location: z.string().trim().max(120, 'La sede o ciudad no puede exceder 120 caracteres').nullable().optional(),
    phone: z.string().trim().max(25, 'El teléfono no puede exceder 25 caracteres').nullable().optional(),
    show_phone: z.boolean().optional(),
    show_email: z.boolean().optional(),
    github_url: z
      .string()
      .trim()
      .url('URL de GitHub inválida')
      .or(z.literal(''))
      .nullable()
      .optional(),
    linkedin_url: z
      .string()
      .trim()
      .url('URL de LinkedIn inválida')
      .or(z.literal(''))
      .nullable()
      .optional(),
    portfolio_url: z
      .string()
      .trim()
      .url('URL de Portafolio inválida')
      .or(z.literal(''))
      .nullable()
      .optional(),
    available_for_tutoring: z.boolean().optional(),
    available_for_projects: z.boolean().optional(),
    project_bio: z.string().trim().max(600).nullable().optional(),
    learning_preferences: z.array(z.string()).max(25).optional(),
    accessibility_preferences: accessibilityPreferencesSchema.nullable().optional(),
    // Campos de DUA y accesibilidad neuroinclusiva
    dua_contrast_mode: z.boolean().optional(),
    dua_font_scale: z.number().min(0.8).max(1.8).optional(),
    dua_adhd_reading_guide: z.boolean().optional(),
    dua_screen_reader_opt: z.boolean().optional(),
    dua_learning_style: z.string().max(50).nullable().optional(),
  })
  .strict(); // Rechaza asignación masiva de campos no autorizados (ej: id, email, is_admin)

export const addOfferedSubjectSchema = z
  .object({
    subject_id: z.string().guid('Selecciona una asignatura del catálogo oficial'),
    level: z.enum(['basic', 'intermediate', 'advanced'], {
      error: () => ({ message: 'Nivel académico inválido. Valores permitidos: basic, intermediate, advanced' }),
    }),
    description: z.string().trim().max(500, 'La descripción no puede exceder 500 caracteres').optional(),
  })
  .strict();

export const addNeededSubjectSchema = z
  .object({
    subject_id: z.string().guid('Selecciona una asignatura del catálogo oficial'),
    current_level: z.enum(['basic', 'intermediate', 'advanced'], {
      error: () => ({ message: 'Nivel académico inválido. Valores permitidos: basic, intermediate, advanced' }),
    }).default('basic'),
    notes: z.string().trim().max(500, 'Las notas no pueden exceder 500 caracteres').optional(),
  })
  .strict();
