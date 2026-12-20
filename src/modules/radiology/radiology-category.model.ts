import mongoose,{Schema,Types} from "mongoose";
export interface RadiologyCategoryDocument {hospitalId:Types.ObjectId;name:string;code?:string;description?:string;isActive:boolean;createdBy?:Types.ObjectId;}
const S=new Schema<RadiologyCategoryDocument>({hospitalId:{type:Schema.Types.ObjectId,ref:"Hospital",required:true,index:true},name:{type:String,required:true,trim:true},code:{type:String,trim:true,uppercase:true},description:{type:String,trim:true,default:""},isActive:{type:Boolean,default:true},createdBy:{type:Schema.Types.ObjectId,ref:"User"}},{timestamps:true});
S.index({hospitalId:1,name:1},{unique:true}); S.index({hospitalId:1,code:1},{sparse:true});
const RadiologyCategory=mongoose.models.RadiologyCategory||mongoose.model<RadiologyCategoryDocument>("RadiologyCategory",S); export default RadiologyCategory;
