import mongoose, { Schema, Types } from "mongoose";
const CounterSchema = new Schema({ hospitalId:{type:Schema.Types.ObjectId,ref:"Hospital",required:true}, dateKey:{type:String,required:true}, sequence:{type:Number,default:0} },{timestamps:true});
CounterSchema.index({hospitalId:1,dateKey:1},{unique:true});
export const RadiologyCounter = mongoose.models.RadiologyCounter || mongoose.model("RadiologyCounter",CounterSchema);
export const RADIOLOGY_MODALITIES=["X_RAY","CT","MRI","ULTRASOUND","MAMMOGRAPHY","DOPPLER","PET_CT","DEXA","FLUOROSCOPY","OTHER"] as const;
export const RADIOLOGY_ORDER_STATUSES=["ORDERED","SCHEDULED","ARRIVED","IN_PROGRESS","COMPLETED","CANCELLED"] as const;
export const RADIOLOGY_PRIORITIES=["NORMAL","URGENT","STAT"] as const;
export async function generateRadiologyOrderNumber(hospitalId:Types.ObjectId){const d=new Date();const key=`${d.getFullYear()}${String(d.getMonth()+1).padStart(2,"0")}${String(d.getDate()).padStart(2,"0")}`;const c=await RadiologyCounter.findOneAndUpdate({hospitalId,dateKey:key},{$inc:{sequence:1},$setOnInsert:{hospitalId,dateKey:key}},{new:true,upsert:true,setDefaultsOnInsert:true});return `RAD-${key}-${String(c.sequence).padStart(4,"0")}`;}
