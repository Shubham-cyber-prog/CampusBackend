const mongoose = require("mongoose");
const ServiceRequest = require("../models/ServiceRequest");
const User = require("../models/User");
const { PRIORITIES, STATUSES } = require("../models/ServiceRequest");

const WORKFLOW = {
  "Pending": ["Under Review", "Rejected"],
  "Under Review": ["Assigned", "Rejected"],
  "Assigned": ["In Progress"],
  "In Progress": ["Resolved"],
  "Resolved": ["Closed"],
  "Closed": [],
  "Rejected": [],
};

const findRequest = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ message: "Invalid request id" });
    return null;
  }
  const request = await ServiceRequest.findById(req.params.id);
  if (!request) {
    res.status(404).json({ message: "Request not found" });
    return null;
  }
  return request;
};

exports.changeStatus = async (req, res) => {
  const request = await findRequest(req, res);
  if (!request) return;

  const { status, priority, adminResponse } = req.body;
  if (status === undefined && priority === undefined && adminResponse === undefined) {
    return res.status(400).json({ message: "Send at least one of status, priority, adminResponse" });
  }

  if (priority !== undefined) {
    if (!PRIORITIES.includes(priority)) {
      return res.status(400).json({ message: "priority must be one of: " + PRIORITIES.join(", ") });
    }
  }
  if (adminResponse !== undefined && typeof adminResponse !== "string") {
    return res.status(400).json({ message: "adminResponse must be text" });
  }

  if (status !== undefined) {
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ message: "status must be one of: " + STATUSES.join(", ") });
    }
    const allowed = WORKFLOW[request.status];
    if (!allowed.includes(status)) {
      return res.status(400).json({
        message: "Invalid status change: " + request.status + " -> " + status,
        allowedNextStatus: allowed,
      });
    }
    if (status === "Assigned" && !request.assignedTo) {
      return res.status(400).json({ message: "Assign the request to a staff member first using /assign" });
    }
    request.status = status;
  }

  if (priority !== undefined) request.priority = priority;
  if (adminResponse !== undefined) request.adminResponse = adminResponse;

  await request.save();
  res.json({ message: "Request updated", request });
};

exports.assignRequest = async (req, res) => {
  const request = await findRequest(req, res);
  if (!request) return;

  const { assignedTo } = req.body;
  if (!assignedTo) {
    return res.status(400).json({ message: "assignedTo (staff user id) is required" });
  }
  if (!mongoose.Types.ObjectId.isValid(assignedTo)) {
    return res.status(400).json({ message: "assignedTo is not a valid id" });
  }

  const staff = await User.findById(assignedTo);
  if (!staff) {
    return res.status(404).json({ message: "Staff member not found" });
  }
  if (staff.role !== "admin") {
    return res.status(400).json({ message: "Request can be assigned only to a staff/admin user" });
  }

  const canAssign = ["Under Review", "Assigned", "In Progress"];
  if (!canAssign.includes(request.status)) {
    return res.status(400).json({
      message: "Cannot assign a request with status " + request.status + ". Move it to Under Review first.",
    });
  }

  request.assignedTo = staff._id;
  if (request.status === "Under Review") {
    request.status = "Assigned";
  }

  await request.save();
  await request.populate("assignedTo", "name email");
  res.json({ message: "Request assigned to " + staff.name, request });
};

exports.dashboard = async (req, res) => {
  const byStatus = await ServiceRequest.aggregate([
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);
  const byPriority = await ServiceRequest.aggregate([
    { $group: { _id: "$priority", count: { $sum: 1 } } },
  ]);
  const byCategory = await ServiceRequest.aggregate([
    { $group: { _id: "$category", count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);

  const statusCount = (name) => {
    const found = byStatus.find((s) => s._id === name);
    return found ? found.count : 0;
  };
  const total = byStatus.reduce((sum, s) => sum + s.count, 0);
  const high = byPriority.find((p) => p._id === "High");

  res.json({
    totalRequests: total,
    pending: statusCount("Pending"),
    inProgress: statusCount("In Progress"),
    resolved: statusCount("Resolved"),
    highPriority: high ? high.count : 0,
    byCategory: byCategory.map((c) => ({ category: c._id, count: c.count })),
  });
};
