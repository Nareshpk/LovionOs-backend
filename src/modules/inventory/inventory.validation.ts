const allowedFields = [
  "medicineId",
  "batchNumber",
  "quantity",
  "purchasePrice",
  "sellingPrice",
  "mrp",
  "reorderLevel",
  "expiryDate",
  "receivedDate",
  "supplierName",
  "notes",
];

const numericFields = ["quantity", "purchasePrice", "sellingPrice", "mrp", "reorderLevel"];

const requiredFields = [
  "medicineId",
  "batchNumber",
  "quantity",
  "purchasePrice",
  "sellingPrice",
  "mrp",
  "expiryDate",
];

export const validateCreateInventory = (body: any): string[] => {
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

  if (body.medicineId && !/^[0-9a-fA-F]{24}$/.test(body.medicineId)) {
    errors.push("Invalid medicine ID");
  }

  if (body.expiryDate && Number.isNaN(Date.parse(body.expiryDate))) {
    errors.push("Invalid expiry date");
  }

  if (body.receivedDate && Number.isNaN(Date.parse(body.receivedDate))) {
    errors.push("Invalid received date");
  }

  if (
    body.sellingPrice !== undefined &&
    body.mrp !== undefined &&
    Number(body.sellingPrice) > Number(body.mrp)
  ) {
    errors.push("Selling price cannot be greater than MRP");
  }

  return errors;
};

export const validateUpdateInventory = (body: any): string[] => {
  const errors: string[] = [];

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

  if (body.medicineId && !/^[0-9a-fA-F]{24}$/.test(body.medicineId)) {
    errors.push("Invalid medicine ID");
  }

  if (body.expiryDate && Number.isNaN(Date.parse(body.expiryDate))) {
    errors.push("Invalid expiry date");
  }

  if (body.receivedDate && Number.isNaN(Date.parse(body.receivedDate))) {
    errors.push("Invalid received date");
  }

  return errors;
};
