const express = require("express");
const router = express.Router();
const asyncHandler = require("../middleware/asyncHandler");
const { protect, allowRoles } = require("../middleware/auth");
const rc = require("../controllers/requestController");
const ac = require("../controllers/adminController");

router.use(protect);

router.post("/", allowRoles("student"), asyncHandler(rc.createRequest));
router.get("/", asyncHandler(rc.getRequests));
router.get("/:id", asyncHandler(rc.getRequestById));
router.put("/:id", asyncHandler(rc.updateRequest));
router.delete("/:id", asyncHandler(rc.deleteRequest));

router.put("/:id/status", allowRoles("admin"), asyncHandler(ac.changeStatus));
router.put("/:id/assign", allowRoles("admin"), asyncHandler(ac.assignRequest));

module.exports = router;
