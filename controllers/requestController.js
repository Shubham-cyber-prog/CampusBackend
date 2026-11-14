const mongoose = require("mongoose");
const ServiceRequest = require("../models/ServiceRequest");
const { CATEGORIES } = require("../models/ServiceRequest");

const findRequestWithAccess = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ message: "Invalid request id" });
    return null;
  }
  const request = await ServiceRequest.findById(req.params.id);
  if (!request) {
    res.status(404).json({ message: "Request not found" });
    return null;
  }
  const isOwner = request.createdBy.toString() === req.user._id.toString();
  if (req.user.role !== "admin" && !isOwner) {
    res.status(403).json({ message: "You can access only your own requests" });
    return null;
  }
  return request;
};

exports.createRequest = async (req, res) => {
  const { title, description, category } = req.body;

  if (!title || !description || !category) {
    return res.status(400).json({ message: "title, description and category are required" });
  }
  if (!CATEGORIES.includes(category)) {
    return res.status(400).json({ message: "category must be one of: " + CATEGORIES.join(", ") });
  }

  const request = await ServiceRequest.create({
    title, description, category, createdBy: req.user._id,
  });
  res.status(201).json({ message: "Request created", request });
};

exports.getRequests = async (req, res) => {
  const filter = {};

  if (req.user.role === "student") {
    filter.createdBy = req.user._id;
  }

  const { status, priority, category, search } = req.query;
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (category) filter.category = category;

  if (search) {
    const safe = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { title: { $regex: safe, $options: "i" } },
      { description: { $regex: safe, $options: "i" } },
    ];
  }

  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;

  const total = await ServiceRequest.countDocuments(filter);
  const requests = await ServiceRequest.find(filter)
    .populate("createdBy", "name email department")
    .populate("assignedTo", "name email")
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  res.json({ total, page, pages: Math.ceil(total / limit), requests });
};

exports.getRequestById = async (req, res) => {
  const request = await findRequestWithAccess(req, res);
  if (!request) return;

  await request.populate([
    { path: "createdBy", select: "name email department" },
    { path: "assignedTo", select: "name email" },
  ]);
  res.json(request);
};

exports.updateRequest = async (req, res) => {
  const request = await findRequestWithAccess(req, res);
  if (!request) return;

  if (request.createdBy.toString() !== req.user._id.toString()) {
    return res.status(403).json({ message: "Only the owner can update this request" });
  }
  if (request.status !== "Pending") {
    return res.status(400).json({ message: "Request can be updated only while it is Pending" });
  }

  const { title, description, category } = req.body;
  if (title === undefined && description === undefined && category === undefined) {
    return res.status(400).json({ message: "Send at least one of title, description, category" });
  }
  if (title !== undefined) {
    if (!title.trim()) return res.status(400).json({ message: "title cannot be empty" });
    request.title = title;
  }
  if (description !== undefined) {
    if (!description.trim()) return res.status(400).json({ message: "description cannot be empty" });
    request.description = description;
  }
  if (category !== undefined) {
    if (!CATEGORIES.includes(category)) {
      return res.status(400).json({ message: "category must be one of: " + CATEGORIES.join(", ") });
    }
    request.category = category;
  }

  await request.save();
  res.json({ message: "Request updated", request });
};

exports.deleteRequest = async (req, res) => {
  const request = await findRequestWithAccess(req, res);
  if (!request) return;

  if (req.user.role === "student" && request.status !== "Pending") {
    return res.status(400).json({ message: "Request can be deleted only while it is Pending" });
  }

  await request.deleteOne();
  res.json({ message: "Request deleted" });
};
