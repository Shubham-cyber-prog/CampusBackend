const express = require("express");
const router = express.Router();
const asyncHandler = require("../middleware/asyncHandler");
const { protect, allowRoles } = require("../middleware/auth");
const { dashboard } = require("../controllers/adminController");

router.get("/dashboard", protect, allowRoles("admin"), asyncHandler(dashboard));

module.exports = router;
