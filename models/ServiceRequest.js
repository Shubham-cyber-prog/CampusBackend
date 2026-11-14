const mongoose = require("mongoose");

const CATEGORIES = [
  "Computer", "Classroom Equipment", "Internet",
  "Hostel Maintenance", "Electrical", "Library", "Other",
];
const PRIORITIES = ["Low", "Medium", "High"];
const STATUSES = [
  "Pending", "Under Review", "Assigned",
  "In Progress", "Resolved", "Closed", "Rejected",
];

const requestSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    category: { type: String, enum: CATEGORIES, required: true },
    priority: { type: String, enum: PRIORITIES, default: "Medium" },
    status: { type: String, enum: STATUSES, default: "Pending" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    adminResponse: { type: String, default: "" },
  },
  { timestamps: true } // adds createdAt and updatedAt automatically
);

module.exports = mongoose.model("ServiceRequest", requestSchema);
module.exports.CATEGORIES = CATEGORIES;
module.exports.PRIORITIES = PRIORITIES;
module.exports.STATUSES = STATUSES;
