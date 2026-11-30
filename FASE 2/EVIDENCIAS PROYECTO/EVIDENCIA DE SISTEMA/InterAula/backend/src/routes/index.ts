import { Router } from 'express';
import adminRoutes from './admin.routes.js';
import academicRoutes from './academic.routes.js';
import profileRoutes from './profile.routes.js';
import tutoringRoutes from './tutoring.routes.js';
import workshopRoutes from './workshop.routes.js';
import verificationRoutes from './verification.routes.js';
import forumRoutes from './forum.routes.js';
import notesRoutes from './notes.routes.js';
import projectRoutes from './project.routes.js';
import aiRoutes from './ai.routes.js';
import learningSpaceRoutes from './learningSpace.routes.js';
import recommendationRoutes from './recommendation.routes.js';
import supportRoutes from './support.routes.js';
import messagingRoutes from './messaging.routes.js';
import moderationRoutes from './moderation.routes.js';

const router = Router();

// Salud y estado del servidor API
router.get('/health', (_req, res) => {
  res.json({
    success: true,
    service: 'InterAula Backend API',
    status: 'operational',
    timestamp: new Date().toISOString(),
  });
});

// Rutas de dominio
router.use('/admin',adminRoutes);
router.use('/academic',academicRoutes);
router.use('/profiles', profileRoutes);
router.use('/tutoring', tutoringRoutes);
router.use('/workshops', workshopRoutes);
router.use('/verification', verificationRoutes);
router.use('/forum', forumRoutes);
router.use('/notes', notesRoutes);
router.use('/projects', projectRoutes);
router.use('/ai', aiRoutes);
router.use('/learning-space', learningSpaceRoutes);
router.use('/recommendations', recommendationRoutes);
router.use('/support', supportRoutes);
router.use('/messages', messagingRoutes);
router.use('/moderation', moderationRoutes);

export default router;
