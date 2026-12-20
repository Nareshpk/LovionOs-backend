import mongoose, { Types } from "mongoose";
import Hospital from "../hospitals/hospital.model";

const db = () => mongoose.connection;
const n = (v: any) => Number(v || 0);
const change = (a: number, b: number) => b ? Number(((a-b)/b*100).toFixed(1)) : (a ? 100 : 0);

function range(from?: string, to?: string) {
  const end = to ? new Date(`${to}T23:59:59.999`) : new Date();
  const start = from ? new Date(`${from}T00:00:00.000`) : new Date(end);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) throw new Error("Invalid date range");
  const duration = end.getTime()-start.getTime()+1;
  return { start, end, previousStart: new Date(start.getTime()-duration), previousEnd: new Date(start.getTime()-1) };
}
async function count(name: string, hospitalId: Types.ObjectId, field: string, start: Date, end: Date, extra = {}) {
  return db().collection(name).countDocuments({ hospitalId, ...extra, [field]: { $gte:start, $lte:end } });
}
export async function getAnalytics(ownerId: string, from?: string, to?: string) {
  if (!Types.ObjectId.isValid(ownerId)) throw new Error("Invalid user");
  const hospital = await Hospital.findOne({ ownerId: new Types.ObjectId(ownerId) }).select("_id");
  if (!hospital) throw new Error("Hospital not found for this user");
  const hospitalId = hospital._id as Types.ObjectId;
  const r = range(from,to);
  const c = (name:string) => db().collection(name);
  const [
    totalPatients,newPatients,oldPatients,opd,oldOpd,admissions,oldAdmissions,discharges,
    billing,oldBilling,beds,depts,pharmacy,revenue,appointments
  ] = await Promise.all([
    c("hospitalpatients").countDocuments({hospitalId}),
    count("hospitalpatients",hospitalId,"createdAt",r.start,r.end),
    count("hospitalpatients",hospitalId,"createdAt",r.previousStart,r.previousEnd),
    count("opdregistrations",hospitalId,"registrationDate",r.start,r.end),
    count("opdregistrations",hospitalId,"registrationDate",r.previousStart,r.previousEnd),
    count("ipdadmissions",hospitalId,"admissionDate",r.start,r.end,{status:"ADMITTED"}),
    count("ipdadmissions",hospitalId,"admissionDate",r.previousStart,r.previousEnd,{status:"ADMITTED"}),
    count("ipdadmissions",hospitalId,"dischargeDate",r.start,r.end,{status:"DISCHARGED"}),
    c("billings").aggregate([
      {$match:{hospitalId,invoiceDate:{$gte:r.start,$lte:r.end},status:{$ne:"cancelled"}}},
      {$group:{_id:null,billed:{$sum:"$totalAmount"},collected:{$sum:"$amountPaid"},outstanding:{$sum:"$balanceDue"},invoices:{$sum:1}}}
    ]).toArray(),
    c("billings").aggregate([
      {$match:{hospitalId,invoiceDate:{$gte:r.previousStart,$lte:r.previousEnd},status:{$ne:"cancelled"}}},
      {$group:{_id:null,collected:{$sum:"$amountPaid"}}}
    ]).toArray(),
    c("hospitalbeds").aggregate([{$match:{hospitalId}},{$group:{_id:"$status",count:{$sum:1}}}]).toArray(),
    c("opdregistrations").aggregate([
      {$match:{hospitalId,registrationDate:{$gte:r.start,$lte:r.end}}},
      {$group:{_id:{$ifNull:["$departmentName","Unassigned"]},visits:{$sum:1}}},
      {$sort:{visits:-1}},{$limit:10}
    ]).toArray(),
    c("medicines").aggregate([
      {$match:{ownerId:new Types.ObjectId(ownerId)}},
      {$group:{_id:null,medicineCount:{$sum:1},lowStock:{$sum:{$cond:[{$lte:["$quantity","$reorderLevel"]},1,0]}},
        expired:{$sum:{$cond:[{$lt:["$expiryDate",new Date()]},1,0]}},stockUnits:{$sum:"$quantity"}}}
    ]).toArray(),
    c("billings").aggregate([
      {$match:{hospitalId,invoiceDate:{$gte:r.start,$lte:r.end},status:{$ne:"cancelled"}}},
      {$group:{_id:{$dateToString:{format:"%Y-%m-%d",date:"$invoiceDate"}},billed:{$sum:"$totalAmount"},collected:{$sum:"$amountPaid"}}},
      {$sort:{_id:1}}
    ]).toArray(),
    c("hospitalappointments").aggregate([
      {$match:{hospitalId,appointmentDate:{$gte:r.start,$lte:r.end}}},
      {$group:{_id:"$status",count:{$sum:1}}}
    ]).toArray()
  ]);
  const b=billing[0]||{}, pb=oldBilling[0]||{};
  const bedMap=Object.fromEntries(beds.map((x:any)=>[String(x._id||"UNKNOWN").toUpperCase(),n(x.count)]));
  const totalBeds=Object.values(bedMap).reduce((a:any,v:any)=>a+v,0) as number;
  const occupied=n(bedMap["OCCUPIED"]);
  return {
    range:{from:r.start.toISOString(),to:r.end.toISOString()},
    kpis:{totalPatients:n(totalPatients),newPatients:n(newPatients),patientGrowth:change(n(newPatients),n(oldPatients)),
      opdVisits:n(opd),opdGrowth:change(n(opd),n(oldOpd)),admissions:n(admissions),
      admissionGrowth:change(n(admissions),n(oldAdmissions)),discharges:n(discharges),
      billed:n(b.billed),collected:n(b.collected),outstanding:n(b.outstanding),invoiceCount:n(b.invoices),
      revenueGrowth:change(n(b.collected),n(pb.collected))},
    beds:{total:totalBeds,occupied,available:n(bedMap["AVAILABLE"]),reserved:n(bedMap["RESERVED"]),
      maintenance:n(bedMap["MAINTENANCE"]),occupancyRate:totalBeds?Number((occupied/totalBeds*100).toFixed(1)):0},
    bedStatus:Object.entries(bedMap).map(([status,count])=>({status,count})),
    departments:depts.map((x:any)=>({department:x._id,visits:n(x.visits)})),
    pharmacy:{medicineCount:n(pharmacy[0]?.medicineCount),lowStock:n(pharmacy[0]?.lowStock),
      expired:n(pharmacy[0]?.expired),stockUnits:n(pharmacy[0]?.stockUnits)},
    dailyRevenue:revenue.map((x:any)=>({date:x._id,billed:n(x.billed),collected:n(x.collected)})),
    appointmentStatuses:appointments.map((x:any)=>({status:String(x._id||"UNKNOWN"),count:n(x.count)}))
  };
}
