# PharmaOS Blood Bank Management Backend

Express + TypeScript + MongoDB/Mongoose backend module.

## Included features

- Blood bank settings
- Donor registration, search, pagination and update
- Donation registration
- Screening result entry and screening-based unit quarantine/release
- Component inventory and expiry marking
- Blood requests and approval/rejection/cancellation
- Cross-match result recording
- Issue only reserved units with a recorded compatible cross-match
- Issue return/transfusion/discard status
- Dashboard and inventory summary

## Install / mount

This module expects `mongoose`, `express`, TypeScript and the existing PharmaOS auth middleware.

In your main server/app file:

```ts
import bloodBankRoutes from "./modules/blood-bank/blood-bank.routes";
app.use("/api/hospital/blood-bank", bloodBankRoutes);
```

If your app mounts modules from another directory, adjust the import path.

## Authentication / hospital scope integration

The controller reads `req.authUser.id` (or `req.authUser._id`) as the authenticated user ID. The service currently uses that ID as `hospitalId` for all records to keep the module self-contained.

**Important:** If your PharmaOS account model uses a hospital owner relationship (for example `Hospital.findOne({ ownerId: userId })`), change `actorId()` in `blood-bank.controller.ts` to resolve and return the actual hospital document `_id`. Do not store the user ID as `hospitalId` unless your existing application does so.

If your auth middleware attaches `req.user` instead of `req.authUser`, update `actorId()` to match your existing `AuthRequest` type.

## API routes

Base URL: `/api/hospital/blood-bank`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/dashboard` | Dashboard metrics |
| GET/PUT | `/settings` | Blood bank profile |
| GET/POST | `/donors` | List / create donors |
| PATCH | `/donors/:id` | Update donor |
| GET/POST | `/donations` | List / create donations |
| GET/POST | `/screenings` | List / record screening |
| GET | `/inventory` | List units |
| GET | `/inventory/summary` | Grouped stock |
| POST | `/inventory/units` | Add component unit |
| GET/POST | `/requests` | List / create blood requests |
| PATCH | `/requests/:id/status` | Approve / reject / cancel |
| GET/POST | `/crossmatches` | List / record cross-match |
| GET/POST | `/issues` | List / issue unit |
| PATCH | `/issues/:id/status` | Mark returned / transfused / discarded |

## Response format

Successful response:

```json
{ "success": true, "data": {} }
```

List responses:

```json
{
  "success": true,
  "data": {
    "items": [],
    "pagination": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 }
  }
}
```

Errors:

```json
{ "success": false, "message": "Reason" }
```

## Example payloads

### Create donor

```json
{
  "firstName": "Karthik",
  "lastName": "Rajan",
  "dateOfBirth": "1990-04-12",
  "gender": "MALE",
  "bloodGroup": "O_POSITIVE",
  "phone": "9876543211",
  "email": "karthik@example.com"
}
```

### Create donation

```json
{
  "donorId": "DONOR_MONGODB_OBJECT_ID",
  "volumeMl": 350,
  "donationType": "WHOLE_BLOOD",
  "collectedBy": "Staff name"
}
```

### Create blood component unit

```json
{
  "donationId": "DONATION_MONGODB_OBJECT_ID",
  "bloodGroup": "O_POSITIVE",
  "component": "PACKED_RBC",
  "volumeMl": 250,
  "collectionDate": "2026-11-20",
  "expiryDate": "2026-12-20",
  "storageLocation": "Refrigerator A / Rack 2"
}
```

A newly created unit remains `QUARANTINED` until its donation has a completed `NON_REACTIVE` screening record.

### Record screening

```json
{
  "donationId": "DONATION_MONGODB_OBJECT_ID",
  "testedBy": "Lab staff",
  "results": [
    { "testName": "HIV_1_2", "result": "NON_REACTIVE" },
    { "testName": "HBSAG", "result": "NON_REACTIVE" },
    { "testName": "HCV", "result": "NON_REACTIVE" },
    { "testName": "MALARIA", "result": "NON_REACTIVE" },
    { "testName": "SYPHILIS", "result": "NON_REACTIVE" }
  ]
}
```

### Create request

```json
{
  "patientName": "Karthik Rajan",
  "patientUhid": "PT-261114-7EBF42",
  "bloodGroup": "O_POSITIVE",
  "component": "PACKED_RBC",
  "unitsRequired": 1,
  "priority": "URGENT",
  "indication": "As entered by the treating clinician"
}
```

### Record cross-match

```json
{
  "requestId": "REQUEST_MONGODB_OBJECT_ID",
  "unitId": "UNIT_MONGODB_OBJECT_ID",
  "result": "COMPATIBLE",
  "method": "Lab method / protocol",
  "performedBy": "Authorized laboratory staff"
}
```

### Issue unit

```json
{
  "requestId": "REQUEST_MONGODB_OBJECT_ID",
  "unitId": "UNIT_MONGODB_OBJECT_ID",
  "issuedBy": "Blood bank staff",
  "receivedBy": "Ward staff"
}
```

## Important production notes

1. This module is a workflow and inventory backend starter, not a substitute for a licensed blood bank information system or local regulatory requirements.
2. Screening and compatibility results must be entered and verified by appropriately qualified personnel. The API does not infer clinical compatibility.
3. Cross-match compatibility is a recorded laboratory decision. Do not use the blood group equality check as a clinical compatibility algorithm.
4. The service uses MongoDB transactions for issuing a unit. Your MongoDB deployment must run as a replica set (including a single-node replica set locally) for transactions to work. If not, configure a replica set before enabling issue transactions.
5. Component preparation and expiry dates are supplied by authorized staff according to validated local SOPs; the backend does not calculate clinical shelf life.
6. Before production, add role-based permissions, audit logs, consent/privacy controls, validated request schemas, rate limiting, and tests. Review all workflows against applicable Indian blood centre regulations and your hospital's SOPs.
7. Add a unique-index migration/reconciliation step before deploying if your database already contains records.
