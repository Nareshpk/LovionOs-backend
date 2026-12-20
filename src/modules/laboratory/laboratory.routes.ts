import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware';
import * as controller from './laboratory.controller';

const router = Router();
router.use(requireAuth);
router.get('/dashboard', controller.dashboard);
router.get('/categories', controller.listCategories);
router.post('/categories', controller.addCategory);
router.patch('/categories/:id', controller.editCategory);
router.get('/tests', controller.listTests);
router.post('/tests', controller.addTest);
router.patch('/tests/:id', controller.editTest);
router.get('/orders', controller.listOrders);
router.post('/orders', controller.addOrder);
router.patch('/orders/:id/status', controller.changeOrderStatus);
router.patch('/orders/:id/results', controller.enterResults);
export default router;
