export interface MedicineInput {
  name: string;
  genericName?: string;
  brand?: string;
  category: string;
  batchNumber: string;
  barcode?: string;
  manufacturer?: string;
  purchasePrice: number;
  sellingPrice: number;
  mrp: number;
  quantity: number;
  reorderLevel: number;
  unit: string;
  expiryDate: string;
  description?: string;
}

const requiredFields = [
  "name",
  "category",
  "batchNumber",
  "purchasePrice",
  "sellingPrice",
  "mrp",
  "quantity",
  "unit",
  "expiryDate",
];

const numericFields = ["purchasePrice", "sellingPrice", "mrp", "quantity", "reorderLevel"];

export const validateCreateMedicine = (body: any): string[] => {
  const errors: string[] = [];

  for (const field of requiredFields) {
    if (body[field] === undefined || body[field] === null || body[field] === "") {
      errors.push(`${field} is required`);
    }
  }

  for (const field of numericFields) {
    if (
      body[field] !== undefined &&
      (!Number.isFinite(Number(body[field])) || Number(body[field]) < 0)
    ) {
      errors.push(`${field} must be a valid non-negative number`);
    }
  }

  if (body.expiryDate && Number.isNaN(Date.parse(body.expiryDate))) {
    errors.push("Invalid expiry date");
  }

  if (
    body.purchasePrice !== undefined &&
    body.sellingPrice !== undefined &&
    Number(body.sellingPrice) > Number(body.mrp)
  ) {
    errors.push("Selling price cannot be greater than MRP");
  }

  return errors;
};

export const validateUpdateMedicine = (body: any): string[] => {
  const errors: string[] = [];

  const allowedFields = [
    ...requiredFields,
    "genericName",
    "brand",
    "barcode",
    "manufacturer",
    "reorderLevel",
    "description",
  ];

  const invalidFields = Object.keys(body).filter((field) => !allowedFields.includes(field));

  if (invalidFields.length > 0) {
    errors.push(`Invalid fields: ${invalidFields.join(", ")}`);
  }

  if (Object.keys(body).length === 0) {
    errors.push("At least one field is required");
  }

  for (const field of numericFields) {
    if (
      body[field] !== undefined &&
      (!Number.isFinite(Number(body[field])) || Number(body[field]) < 0)
    ) {
      errors.push(`${field} must be a valid non-negative number`);
    }
  }

  if (body.expiryDate && Number.isNaN(Date.parse(body.expiryDate))) {
    errors.push("Invalid expiry date");
  }

  return errors;
};
