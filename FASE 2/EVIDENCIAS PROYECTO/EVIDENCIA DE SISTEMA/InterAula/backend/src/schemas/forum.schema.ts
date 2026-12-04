import { z } from 'zod';
import { BUSINESS_RULES } from '../constants/businessRules.js';

const F_RULES = BUSINESS_RULES.FORUM;

export const createForumPostSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(F_RULES.POST.MIN_TITLE_LENGTH, `El título debe tener al menos ${F_RULES.POST.MIN_TITLE_LENGTH} caracteres`)
      .max(F_RULES.POST.MAX_TITLE_LENGTH),
    description: z
      .string()
      .trim()
      .min(F_RULES.POST.MIN_DESCRIPTION_LENGTH, `El contenido debe tener al menos ${F_RULES.POST.MIN_DESCRIPTION_LENGTH} caracteres`)
      .max(F_RULES.POST.MAX_DESCRIPTION_LENGTH),
    category: z.string().trim().min(2).max(80).default('General'),
    post_type: z.enum(['pregunta', 'discusion', 'duda', 'recurso','desafio']).default('pregunta'),
    challenge_difficulty:z.enum(['basic','intermediate','advanced']).optional(),
    challenge_deadline:z.iso.datetime({offset:true}).nullable().optional(),
    challenge_resources:z.array(z.object({title:z.string().trim().min(2).max(120),url:z.url({protocol:/^https$/}).max(2000)}).strict()).max(5).optional(),
    subject_id: z.string().guid().nullable().optional(),
    tags: z.array(z.string().trim().max(30)).max(F_RULES.POST.MAX_TAGS).default([]),
  })
  .strict().superRefine((value,context)=>{
    if(value.post_type==='desafio'){
      if(!value.subject_id)context.addIssue({code:'custom',path:['subject_id'],message:'Elige la materia del desafío.'});
      if(!value.challenge_difficulty)context.addIssue({code:'custom',path:['challenge_difficulty'],message:'Indica la dificultad del desafío.'});
    }else if(value.challenge_difficulty!==undefined||value.challenge_deadline!==undefined||value.challenge_resources!==undefined){
      context.addIssue({code:'custom',message:'Los detalles de desafío corresponden a ese tipo de publicación.'});
    }
  });

export const updateForumPostSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(F_RULES.POST.MIN_TITLE_LENGTH, `El título debe tener al menos ${F_RULES.POST.MIN_TITLE_LENGTH} caracteres`)
      .max(F_RULES.POST.MAX_TITLE_LENGTH)
      .optional(),
    description: z
      .string()
      .trim()
      .min(F_RULES.POST.MIN_DESCRIPTION_LENGTH, `El contenido debe tener al menos ${F_RULES.POST.MIN_DESCRIPTION_LENGTH} caracteres`)
      .max(F_RULES.POST.MAX_DESCRIPTION_LENGTH)
      .optional(),
    category: z.string().trim().min(2).max(80).optional(),
    post_type: z.enum(['pregunta', 'discusion', 'duda', 'recurso','desafio']).optional(),
    challenge_difficulty:z.enum(['basic','intermediate','advanced']).optional(),
    challenge_deadline:z.iso.datetime({offset:true}).nullable().optional(),
    challenge_resources:z.array(z.object({title:z.string().trim().min(2).max(120),url:z.url({protocol:/^https$/}).max(2000)}).strict()).max(5).optional(),
    subject_id: z.string().guid().nullable().optional(),
    tags: z.array(z.string().trim().max(30)).max(F_RULES.POST.MAX_TAGS).optional(),
  })
  .strict();

export const createForumReplySchema = z
  .object({
    reply_kind:z.enum(['comment','solution']).optional(),
    reasoning:z.string().trim().min(20).max(5000).optional(),
    parent_reply_id:z.string().guid().nullable().optional(),
    content: z
      .string()
      .trim()
      .min(F_RULES.REPLY.MIN_CONTENT_LENGTH, `La respuesta debe tener al menos ${F_RULES.REPLY.MIN_CONTENT_LENGTH} caracteres`)
      .max(F_RULES.REPLY.MAX_CONTENT_LENGTH),
  })
  .strict();

export const updateForumReplySchema = z
  .object({
    expected_version:z.number().int().positive().optional(),
    reasoning:z.string().trim().min(20).max(5000).optional(),
    content: z
      .string()
      .trim()
      .min(F_RULES.REPLY.MIN_CONTENT_LENGTH, `La respuesta debe tener al menos ${F_RULES.REPLY.MIN_CONTENT_LENGTH} caracteres`)
      .max(F_RULES.REPLY.MAX_CONTENT_LENGTH),
  })
  .strict();

export const toggleSolvedSchema = z
  .object({
    is_solved: z.boolean().optional(),
  })
  .strict();
export const challengeStateSchema=z.object({expected_version:z.number().int().positive(),state:z.enum(['open','under_review','resolved','closed']),feedback:z.string().trim().min(20).max(2000)}).strict();
export const solutionReviewSchema=z.object({expected_version:z.number().int().positive(),featured:z.boolean(),feedback:z.string().trim().min(20).max(2000)}).strict();
