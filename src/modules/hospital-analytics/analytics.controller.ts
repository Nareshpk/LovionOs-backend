import { Request, Response } from "express";
import { getAnalytics } from "./analytics.service";
export async function analyticsOverview(req: Request, res: Response) {
  try {
    const ownerId=(req as any).authUser?.id;
    if(!ownerId) return res.status(401).json({success:false,message:"Unauthorized"});
    const data=await getAnalytics(ownerId,req.query.from as string,req.query.to as string);
    return res.json({success:true,data});
  } catch(e) {
    const message=e instanceof Error?e.message:"Unable to load analytics";
    return res.status(message==="Hospital not found for this user"?404:400).json({success:false,message});
  }
}
