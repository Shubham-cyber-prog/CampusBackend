# Campus Service Request & Issue Management System (Backend)

CS3542 Full Stack Development-II Lab Assessment

**Tech:** Node.js, Express.js, MongoDB (Mongoose), JWT, bcrypt

## Setup
1. Install Node.js and MongoDB (or use a MongoDB Atlas connection string)
2. `npm install`
3. Check `.env` (MONGO_URI, JWT_SECRET, ADMIN_SECRET)
4. `npm start` -> server runs on http://localhost:5000
5. `npm test` -> runs automated API tests (needs MongoDB running)

## Folder structure
```
config/db.js                 MongoDB connection
models/User.js               User schema
models/ServiceRequest.js     ServiceRequest schema (ObjectId refs to User)
middleware/auth.js           protect (JWT) and allowRoles (role check)
middleware/errorHandler.js   404 and common error handling
controllers/                 authController, requestController, adminController
routes/                      authRoutes, requestRoutes, adminRoutes
app.js, server.js            Express app and server start
test/api.test.js             API tests
```

## Admin account
Anyone can register as student. To register an admin, send
`"role": "admin"` and `"adminSecret": "<ADMIN_SECRET from .env>"` in register body.

## Status workflow
```
Pending -> Under Review -> Assigned -> In Progress -> Resolved -> Closed
Pending / Under Review -> Rejected
```
Invalid jumps (e.g. Pending -> Closed) return 400 with the allowed next statuses.
`Assigned` needs a staff member, so use `/assign` first (assigning an
Under Review request moves it to Assigned automatically).

## Endpoints
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | /api/auth/register | Public | Register user |
| POST | /api/auth/login | Public | Login, receive token |
| POST | /api/requests | Student | Create request |
| GET | /api/requests | Student / Admin | List requests (student: own only) |
| GET | /api/requests/:id | Owner / Admin | Get one request |
| PUT | /api/requests/:id | Owner | Update (only while Pending) |
| DELETE | /api/requests/:id | Owner / Admin | Delete (owner only while Pending) |
| PUT | /api/requests/:id/status | Admin | Change status, set priority, add adminResponse |
| PUT | /api/requests/:id/assign | Admin | Assign to staff (admin user) |
| GET | /api/admin/dashboard | Admin | Statistics (MongoDB aggregation) |

Header for protected routes: `Authorization: Bearer <token>`

List query params: `?status=Pending&priority=High&category=Internet&search=wifi&page=1&limit=10`

Categories: Computer, Classroom Equipment, Internet, Hostel Maintenance, Electrical, Library, Other
Priority: Low, Medium, High

## Sample requests (Postman / Thunder Client)
Register admin
```
POST /api/auth/register
{ "name":"Admin","email":"admin@college.com","password":"admin123","role":"admin","adminSecret":"admin_register_code" }
```
Create request (student token)
```
POST /api/requests
{ "title":"WiFi not working","description":"No internet in hostel block B","category":"Internet" }
```
Change status + priority + response (admin token)
```
PUT /api/requests/<id>/status
{ "status":"Under Review","priority":"High","adminResponse":"We are checking" }
```
Assign (admin token)
```
PUT /api/requests/<id>/assign
{ "assignedTo":"<staff admin user id>" }
```
Dashboard response
```
{ "totalRequests":5,"pending":2,"inProgress":0,"resolved":0,"highPriority":2,
  "byCategory":[{"category":"Electrical","count":1}, ...] }
```

## Status codes used
400 validation error / invalid workflow jump, 401 no or invalid token,
403 wrong role or not owner, 404 record not found.
# CampusBackend
