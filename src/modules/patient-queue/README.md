# Patient Queue module

Place this folder at `backend/src/modules/patient-queue`.

Mount the router behind the existing API prefix, for example:

```ts
app.use("/api/hospital/opd/queue", patientQueueRoutes);
```

The module follows the OPD Registration conventions:
- `requireAuth` is applied at router level.
- Controllers read the authenticated owner from `req.authUser?.id`.
- Hospital is resolved through `Hospital.ownerId`.
- Patient and doctor records are validated against the same hospital.
- List response returns `data` and `pagination`.
- Model refs use `HospitalPatient` and `HospitalDoctor`.

Endpoints:
- `POST /` create queue entry
- `GET /` list/filter/paginate
- `POST /call-next` call the next waiting patient (optional `doctorId` in body)
- `GET /:id` fetch one
- `PATCH /:id` update
- `DELETE /:id` delete

Filters: `page`, `limit`, `search`, `status`, `patientId`, `doctorId`, `visitType`, `priority`, `queueDate` (`YYYY-MM-DD`).

Important: token generation uses a latest-token lookup followed by insert. The unique index prevents duplicate tokens but simultaneous requests can still race and one may receive a duplicate-key error. For production concurrency, use an atomic per-hospital/per-day counter collection or a transaction with retry.
