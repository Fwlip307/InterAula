import {assertForumParticipation} from '../lib/forumPermissions.js';
import { Router } from 'express';
import { forumController } from '../controllers/forum.controller.js';
import { requireAuth, optionalAuth } from '../middlewares/auth.middleware.js';
import { validateRequest, validateUuidParams } from '../middlewares/validate.middleware.js';
import {forumChallengeService} from '../services/forumChallenge.service.js';
import {challengeStateSchema,solutionReviewSchema} from '../schemas/forum.schema.js';
import type {AuthenticatedRequest} from '../types/index.js';
import {createRateLimiter} from '../middlewares/rateLimit.middleware.js';
import {
  createForumPostSchema,
  updateForumPostSchema,
  createForumReplySchema,
  updateForumReplySchema,
  toggleSolvedSchema,
} from '../schemas/forum.schema.js';

const router = Router();
const participation:import('express').RequestHandler=async(req:AuthenticatedRequest,_res,next)=>{try{await assertForumParticipation(req.user!);next();}catch(error){next(error);}};
validateUuidParams(router);
router.get('/context',requireAuth,async(req:AuthenticatedRequest,res,next)=>{try{res.json({success:true,data:await forumChallengeService.context(req.token!,req.user!)});}catch(error){next(error);}});
router.patch('/posts/:id/challenge/state',requireAuth,participation,createRateLimiter(30),validateRequest({body:challengeStateSchema}),async(req:AuthenticatedRequest,res,next)=>{try{await forumChallengeService.state(req.token!,req.params.id,req.body);res.json({success:true,data:{success:true}});}catch(error){next(error);}});
router.patch('/replies/:replyId/review',requireAuth,participation,createRateLimiter(30),validateRequest({body:solutionReviewSchema}),async(req:AuthenticatedRequest,res,next)=>{try{await forumChallengeService.review(req.token!,req.params.replyId,req.body);res.json({success:true,data:{success:true}});}catch(error){next(error);}});

// Consultar publicaciones en el foro (público con sesión opcional para saber votos propios)
router.get('/posts', optionalAuth, forumController.getPosts);

// Consultar detalle de publicación y sus respuestas
router.get('/posts/:id', optionalAuth, forumController.getPostById);

// Crear nueva publicación en el foro (requiere autenticación)
router.post(
  '/posts',
  requireAuth,
  participation,
  validateRequest({ body: createForumPostSchema }),
  forumController.createPost
);

// Editar publicación propia; el administrador utiliza exclusivamente moderación.
router.put(
  '/posts/:id',
  requireAuth,
  participation,
  validateRequest({ body: updateForumPostSchema }),
  forumController.updatePost
);

// Eliminar publicación propia; la retirada administrativa usa la API auditada.
router.delete('/posts/:id', requireAuth, participation, forumController.deletePost);

// Votar o quitar voto de una publicación
router.post('/posts/:id/upvote', requireAuth, participation, forumController.upvotePost);

// Marcar pregunta como resuelta (solo autor).
router.patch(
  '/posts/:id/solved',
  requireAuth,
  participation,
  validateRequest({ body: toggleSolvedSchema }),
  forumController.toggleSolved
);

// Consultar respuestas de una publicación
router.get('/posts/:id/replies', optionalAuth, forumController.getReplies);

// Publicar respuesta en una publicación
router.post(
  '/posts/:id/replies',
  requireAuth,
  participation,
  validateRequest({ body: createForumReplySchema }),
  forumController.createReply
);

// Editar respuesta propia
router.put(
  '/replies/:replyId',
  requireAuth,
  participation,
  validateRequest({ body: updateForumReplySchema }),
  forumController.updateReply
);

// Eliminar respuesta propia
router.delete('/replies/:replyId', requireAuth, participation, forumController.deleteReply);

// Marcar respuesta como solución aceptada (solo autor de la pregunta)
router.patch(
  '/posts/:id/replies/:replyId/solution',
  requireAuth,
  participation,
  forumController.markReplyAsSolution
);

export default router;
