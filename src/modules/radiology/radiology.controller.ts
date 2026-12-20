import {NextFunction,Response,RequestHandler} from "express"; import {AuthRequest} from "../../middleware/auth.middleware"; import * as service from "./radiology.service";
function auth(req:AuthRequest){const id=req.authUser?.id;if(!id){const e:any=new Error("Unauthorized");e.statusCode=401;throw e;}return {ownerId:String(id),userId:String(id)};}
function send(res:Response,data:unknown,message="Success",status=200){return res.status(status).json({success:true,message,data});}
function handler(fn:(req:AuthRequest,res:Response)=>Promise<unknown>):RequestHandler{return(req,res,next:NextFunction)=>{Promise.resolve(fn(req as AuthRequest,res)).catch(next);};}
export const getDashboard=handler(async(req,res)=>{const a=auth(req);return send(res,await service.getDashboard(a.ownerId,a.userId),"Radiology dashboard loaded.");});
export const createCategory=handler(async(req,res)=>{const a=auth(req);return send(res,await service.createCategory(a.ownerId,a.userId,req.body),"Category created.",201);});
export const listCategories=handler(async(req,res)=>{const a=auth(req);return send(res,await service.listCategories(a.ownerId,a.userId,req.query),"Categories loaded.");});
export const updateCategory=handler(async(req,res)=>{const a=auth(req);return send(res,await service.updateCategory(a.ownerId,a.userId,req.params.id,req.body),"Category updated.");});
export const createTest=handler(async(req,res)=>{const a=auth(req);return send(res,await service.createTest(a.ownerId,a.userId,req.body),"Radiology test created.",201);});
export const listTests=handler(async(req,res)=>{const a=auth(req);return send(res,await service.listTests(a.ownerId,a.userId,req.query),"Radiology tests loaded.");});
export const updateTest=handler(async(req,res)=>{const a=auth(req);return send(res,await service.updateTest(a.ownerId,a.userId,req.params.id,req.body),"Radiology test updated.");});
export const createOrder=handler(async(req,res)=>{const a=auth(req);return send(res,await service.createOrder(a.ownerId,a.userId,req.body),"Radiology order created.",201);});
export const listOrders=handler(async(req,res)=>{const a=auth(req);return send(res,await service.listOrders(a.ownerId,a.userId,req.query),"Radiology orders loaded.");});
export const getOrderById=handler(async(req,res)=>{const a=auth(req);return send(res,await service.getOrderById(a.ownerId,a.userId,req.params.id),"Radiology order loaded.");});
export const updateOrderStatus=handler(async(req,res)=>{const a=auth(req);return send(res,await service.updateOrderStatus(a.ownerId,a.userId,req.params.id,String(req.body.status||"")),"Order status updated.");});
export const createAppointment=handler(async(req,res)=>{const a=auth(req);return send(res,await service.createAppointment(a.ownerId,a.userId,req.body),"Appointment scheduled.",201);});
export const listAppointments=handler(async(req,res)=>{const a=auth(req);return send(res,await service.listAppointments(a.ownerId,a.userId,req.query),"Appointments loaded.");});
export const updateAppointment=handler(async(req,res)=>{const a=auth(req);return send(res,await service.updateAppointment(a.ownerId,a.userId,req.params.id,req.body),"Appointment updated.");});
export const createOrUpdateResult=handler(async(req,res)=>{const a=auth(req);return send(res,await service.createOrUpdateResult(a.ownerId,a.userId,req.body),"Result saved.",201);});
export const listResults=handler(async(req,res)=>{const a=auth(req);return send(res,await service.listResults(a.ownerId,a.userId,req.query),"Results loaded.");});
export const finalizeResult=handler(async(req,res)=>{const a=auth(req);return send(res,await service.finalizeResult(a.ownerId,a.userId,req.params.id),"Result finalized.");});
