process.env.JWT_SECRET = "testsecret";
process.env.ADMIN_SECRET = "admin_register_code";
process.env.MONGO_URI = "mongodb://127.0.0.1:27017/campus_test_db";

const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../app");
const User = require("../models/User");

let passed = 0, failed = 0;
const check = (name, cond) => {
  if (cond) { passed++; console.log("PASS -", name); }
  else { failed++; console.log("FAIL -", name); }
};
const auth = (t) => ({ Authorization: "Bearer " + t });

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await mongoose.connection.dropDatabase();
  await User.init();

  let r = await request(app).post("/api/auth/register").send({ name: "Rahul", email: "rahul@test.com", password: "rahul123", department: "CSE" });
  check("register student", r.status === 201 && r.body.user.role === "student");
  r = await request(app).post("/api/auth/register").send({ name: "Rahul", email: "rahul@test.com", password: "rahul123" });
  check("duplicate email rejected (400)", r.status === 400);
  r = await request(app).post("/api/auth/register").send({ name: "A", email: "bad", password: "123456" });
  check("invalid email rejected", r.status === 400);
  r = await request(app).post("/api/auth/register").send({ name: "A", email: "a@a.com", password: "123" });
  check("short password rejected", r.status === 400);
  r = await request(app).post("/api/auth/register").send({ name: "Hacker", email: "h@test.com", password: "123456", role: "admin" });
  check("admin register without secret -> 403", r.status === 403);
  await request(app).post("/api/auth/register").send({ name: "Sita", email: "sita@test.com", password: "sita123" });
  r = await request(app).post("/api/auth/register").send({ name: "Admin One", email: "admin@test.com", password: "admin123", role: "admin", adminSecret: "admin_register_code" });
  check("register admin with secret", r.status === 201 && r.body.user.role === "admin");
  const adminUser = r.body.user;
  await request(app).post("/api/auth/register").send({ name: "Staff Ram", email: "ram@test.com", password: "ram12345", role: "admin", adminSecret: "admin_register_code" });

  const dbUser = await User.findOne({ email: "rahul@test.com" });
  check("password stored hashed (bcrypt)", dbUser.password.startsWith("$2") && dbUser.password !== "rahul123");

  r = await request(app).post("/api/auth/login").send({ email: "rahul@test.com", password: "wrong" });
  check("wrong password -> 401", r.status === 401);
  r = await request(app).post("/api/auth/login").send({ email: "rahul@test.com" });
  check("login missing password -> 400", r.status === 400);
  const student = (await request(app).post("/api/auth/login").send({ email: "rahul@test.com", password: "rahul123" })).body.token;
  const student2 = (await request(app).post("/api/auth/login").send({ email: "sita@test.com", password: "sita123" })).body.token;
  const admin = (await request(app).post("/api/auth/login").send({ email: "admin@test.com", password: "admin123" })).body.token;
  const ram = await User.findOne({ email: "ram@test.com" });
  check("login returns tokens", !!student && !!student2 && !!admin);

  check("no token -> 401", (await request(app).get("/api/requests")).status === 401);
  check("fake token -> 401", (await request(app).get("/api/requests").set(auth("abc"))).status === 401);

  r = await request(app).post("/api/requests").set(auth(student)).send({ title: "Internet down", description: "No WiFi in hostel block B", category: "Internet" });
  check("student creates request (status Pending)", r.status === 201 && r.body.request.status === "Pending" && r.body.request.priority === "Medium");
  const id1 = r.body.request._id;
  r = await request(app).post("/api/requests").set(auth(student)).send({ title: "Projector not working", description: "Room 301 projector broken", category: "Classroom Equipment", priority: "High", status: "Closed" });
  check("student cannot set own status/priority", r.status === 201 && r.body.request.status === "Pending" && r.body.request.priority === "Medium");
  const id2 = r.body.request._id;
  r = await request(app).post("/api/requests").set(auth(student2)).send({ title: "Library book missing", description: "No DBMS book available", category: "Library" });
  const id3 = r.body.request._id;
  r = await request(app).post("/api/requests").set(auth(student)).send({ title: "x" });
  check("create validation -> 400", r.status === 400);
  r = await request(app).post("/api/requests").set(auth(student)).send({ title: "x", description: "y", category: "Food" });
  check("invalid category -> 400", r.status === 400);
  r = await request(app).post("/api/requests").set(auth(admin)).send({ title: "x", description: "y", category: "Other" });
  check("admin cannot create request -> 403", r.status === 403);

  r = await request(app).get("/api/requests/" + id1).set(auth(student));
  check("createdBy is populated user (ObjectId ref)", r.status === 200 && r.body.createdBy.name === "Rahul");

  r = await request(app).get("/api/requests").set(auth(student));
  check("student sees only own requests (2)", r.body.total === 2);
  r = await request(app).get("/api/requests").set(auth(admin));
  check("admin sees all requests (3)", r.body.total === 3);
  check("student cannot view other's request -> 403", (await request(app).get("/api/requests/" + id3).set(auth(student))).status === 403);
  check("admin views any request", (await request(app).get("/api/requests/" + id3).set(auth(admin))).status === 200);
  check("missing record -> 404", (await request(app).get("/api/requests/64b7f0f0f0f0f0f0f0f0f0f0").set(auth(admin))).status === 404);
  check("bad id format -> 400", (await request(app).get("/api/requests/abc").set(auth(admin))).status === 400);

  r = await request(app).put("/api/requests/" + id1).set(auth(student)).send({ title: "Internet not working" });
  check("owner updates Pending request", r.status === 200 && r.body.request.title === "Internet not working");
  check("non-owner cannot update -> 403", (await request(app).put("/api/requests/" + id1).set(auth(student2)).send({ title: "hack" })).status === 403);
  check("admin cannot use owner update -> 403", (await request(app).put("/api/requests/" + id1).set(auth(admin)).send({ title: "hack" })).status === 403);
  check("non-owner cannot delete -> 403", (await request(app).delete("/api/requests/" + id1).set(auth(student2))).status === 403);

  check("student cannot change status -> 403", (await request(app).put("/api/requests/" + id1 + "/status").set(auth(student)).send({ status: "Under Review" })).status === 403);
  r = await request(app).put("/api/requests/" + id1 + "/status").set(auth(admin)).send({ status: "Closed" });
  check("Pending -> Closed rejected (400)", r.status === 400 && Array.isArray(r.body.allowedNextStatus));
  r = await request(app).put("/api/requests/" + id1 + "/status").set(auth(admin)).send({ status: "Resolved" });
  check("Pending -> Resolved rejected", r.status === 400);
  r = await request(app).put("/api/requests/" + id1 + "/status").set(auth(admin)).send({ status: "Flying" });
  check("unknown status rejected", r.status === 400);
  r = await request(app).put("/api/requests/" + id1 + "/status").set(auth(admin)).send({});
  check("empty body rejected", r.status === 400);
  r = await request(app).put("/api/requests/" + id1 + "/status").set(auth(admin)).send({ priority: "Urgent" });
  check("invalid priority rejected", r.status === 400);

  r = await request(app).put("/api/requests/" + id1 + "/assign").set(auth(admin)).send({ assignedTo: ram._id });
  check("cannot assign a Pending request", r.status === 400);

  r = await request(app).put("/api/requests/" + id1 + "/status").set(auth(admin)).send({ status: "Under Review", priority: "High", adminResponse: "We are checking" });
  check("Pending -> Under Review + priority + response", r.status === 200 && r.body.request.status === "Under Review" && r.body.request.priority === "High" && r.body.request.adminResponse === "We are checking");

  r = await request(app).put("/api/requests/" + id1 + "/status").set(auth(admin)).send({ status: "Assigned" });
  check("Assigned without staff rejected", r.status === 400);
  check("student cannot assign -> 403", (await request(app).put("/api/requests/" + id1 + "/assign").set(auth(student)).send({ assignedTo: ram._id })).status === 403);
  r = await request(app).put("/api/requests/" + id1 + "/assign").set(auth(admin)).send({ assignedTo: dbUser._id });
  check("cannot assign to a student", r.status === 400);
  r = await request(app).put("/api/requests/" + id1 + "/assign").set(auth(admin)).send({ assignedTo: "123" });
  check("assign invalid id -> 400", r.status === 400);
  r = await request(app).put("/api/requests/" + id1 + "/assign").set(auth(admin)).send({ assignedTo: "64b7f0f0f0f0f0f0f0f0f0f0" });
  check("assign unknown staff -> 404", r.status === 404);
  r = await request(app).put("/api/requests/" + id1 + "/assign").set(auth(admin)).send({ assignedTo: ram._id });
  check("assign to staff (auto Under Review -> Assigned)", r.status === 200 && r.body.request.status === "Assigned" && r.body.request.assignedTo.name === "Staff Ram");

  r = await request(app).put("/api/requests/" + id1 + "/status").set(auth(admin)).send({ status: "Resolved" });
  check("Assigned -> Resolved rejected (skip)", r.status === 400);
  r = await request(app).put("/api/requests/" + id1 + "/status").set(auth(admin)).send({ status: "In Progress" });
  check("Assigned -> In Progress", r.status === 200);
  check("update blocked after Pending (400)", (await request(app).put("/api/requests/" + id1).set(auth(student)).send({ title: "late" })).status === 400);
  check("student delete blocked after Pending (400)", (await request(app).delete("/api/requests/" + id1).set(auth(student))).status === 400);
  r = await request(app).put("/api/requests/" + id1 + "/status").set(auth(admin)).send({ status: "Resolved", adminResponse: "WiFi router replaced" });
  check("In Progress -> Resolved", r.status === 200 && r.body.request.status === "Resolved");
  r = await request(app).get("/api/requests/" + id1).set(auth(student));
  check("student can view admin response", r.body.adminResponse === "WiFi router replaced" && r.body.status === "Resolved");
  r = await request(app).put("/api/requests/" + id1 + "/status").set(auth(admin)).send({ status: "In Progress" });
  check("Resolved cannot go back", r.status === 400);
  r = await request(app).put("/api/requests/" + id1 + "/status").set(auth(admin)).send({ status: "Closed" });
  check("Resolved -> Closed", r.status === 200);
  r = await request(app).put("/api/requests/" + id1 + "/status").set(auth(admin)).send({ status: "Rejected" });
  check("Closed is final", r.status === 400);

  r = await request(app).put("/api/requests/" + id3 + "/status").set(auth(admin)).send({ status: "Rejected" });
  check("Pending -> Rejected", r.status === 200);
  r = await request(app).put("/api/requests/" + id2 + "/status").set(auth(admin)).send({ status: "Under Review", priority: "High" });
  r = await request(app).put("/api/requests/" + id2 + "/status").set(auth(admin)).send({ status: "Rejected" });
  check("Under Review -> Rejected", r.status === 200);

  await request(app).post("/api/requests").set(auth(student)).send({ title: "Tube light fused", description: "Electrical issue in room 12", category: "Electrical" });
  await request(app).post("/api/requests").set(auth(student)).send({ title: "Lab PC not booting", description: "Computer in lab 2", category: "Computer" });
  r = await request(app).get("/api/requests?search=booting").set(auth(admin));
  check("search keyword", r.body.total === 1);
  r = await request(app).get("/api/requests?search=(").set(auth(admin));
  check("search with special char does not crash", r.status === 200);
  r = await request(app).get("/api/requests?status=Pending").set(auth(admin));
  check("filter by status", r.body.total === 2);
  r = await request(app).get("/api/requests?priority=High").set(auth(admin));
  check("filter by priority", r.body.total === 2);
  r = await request(app).get("/api/requests?category=Electrical").set(auth(admin));
  check("filter by category", r.body.total === 1);
  r = await request(app).get("/api/requests?status=Pending&category=Computer").set(auth(admin));
  check("combined filters", r.body.total === 1);
  r = await request(app).get("/api/requests?search=booting").set(auth(student2));
  check("student filters only inside own data", r.body.total === 0);
  r = await request(app).get("/api/requests?limit=2&page=1").set(auth(admin));
  check("pagination", r.body.requests.length === 2 && r.body.pages === 3);

  check("student dashboard -> 403", (await request(app).get("/api/admin/dashboard").set(auth(student))).status === 403);
  check("no token dashboard -> 401", (await request(app).get("/api/admin/dashboard")).status === 401);
  r = await request(app).get("/api/admin/dashboard").set(auth(admin));
  console.log(JSON.stringify(r.body));
  check("dashboard total = 5", r.body.totalRequests === 5);
  check("dashboard pending = 2", r.body.pending === 2);
  check("dashboard inProgress = 0", r.body.inProgress === 0);
  check("dashboard resolved = 0 (one Closed)", r.body.resolved === 0);
  check("dashboard highPriority = 2", r.body.highPriority === 2);
  check("dashboard byCategory bonus", Array.isArray(r.body.byCategory) && r.body.byCategory.length === 5);

  r = await request(app).delete("/api/requests/" + id3).set(auth(student2));
  check("student cannot delete Rejected request (400)", r.status === 400);
  r = await request(app).post("/api/requests").set(auth(student2)).send({ title: "Temp", description: "to delete", category: "Other" });
  const tempId = r.body.request._id;
  check("owner deletes Pending request", (await request(app).delete("/api/requests/" + tempId).set(auth(student2))).status === 200);
  check("deleted -> 404", (await request(app).get("/api/requests/" + tempId).set(auth(admin))).status === 404);
  check("admin deletes any request", (await request(app).delete("/api/requests/" + id1).set(auth(admin))).status === 200);
  check("unknown route -> 404", (await request(app).get("/api/nothing")).status === 404);
  r = await request(app).post("/api/auth/login").set("Content-Type", "application/json").send("{bad json");
  check("invalid JSON -> 400", r.status === 400);

  console.log("\nTotal passed:", passed, " failed:", failed);
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  process.exit(failed ? 1 : 0);
})();
