
import prisma from "../config/prisma.js";

const leaveTypes = ["CASUAL", "SICK", "EARNED", "UNPAID", "OTHER"];

const calculateTotalDays = (startDate, endDate) => {
  const start = new Date(startDate);
  const end = new Date(endDate);

  const difference = end.getTime() - start.getTime();

  return Math.floor(difference / (1000 * 60 * 60 * 24)) + 1;
};

// GET ALL LEAVE REQUESTS
export const getLeaves = async (req, res) => {
  try {
    const { status, employeeId, departmentId, search } = req.query;

    const where = {};

    if (status) where.status = status.toUpperCase();

    if (employeeId) {
      where.employeeId = Number(employeeId);
    }

    if (departmentId) {
      where.employee = {
        departmentId: Number(departmentId),
      };
    }

    if (search) {
      where.employee = {
        ...(where.employee || {}),
        OR: [
          { firstName: { contains: search } },
          { lastName: { contains: search } },
          { employeeCode: { contains: search } },
        ],
      };
    }

    const leaves = await prisma.leaveRequest.findMany({
      where,
      include: {
        employee: {
          include: {
            department: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.status(200).json({
      success: true,
      count: leaves.length,
      leaves,
    });
  } catch (error) {
    console.error("Get leaves error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch leave requests",
    });
  }
};

// GET SINGLE LEAVE REQUEST
export const getLeaveById = async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid leave ID",
      });
    }

    const leave = await prisma.leaveRequest.findUnique({
      where: { id },
      include: {
        employee: {
          include: {
            department: true,
          },
        },
      },
    });

    if (!leave) {
      return res.status(404).json({
        success: false,
        message: "Leave request not found",
      });
    }

    res.status(200).json({
      success: true,
      leave,
    });
  } catch (error) {
    console.error("Get leave error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch leave details",
    });
  }
};

// CREATE LEAVE REQUEST
export const createLeave = async (req, res) => {
  try {
    const {
      employeeId,
      leaveType,
      startDate,
      endDate,
      reason,
    } = req.body;

    if (
      !employeeId ||
      !leaveType ||
      !startDate ||
      !endDate ||
      !reason?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "All required fields must be provided",
      });
    }

    const parsedEmployeeId = Number(employeeId);

    if (!Number.isInteger(parsedEmployeeId) || parsedEmployeeId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    const normalizedLeaveType = leaveType.toUpperCase();

    if (!leaveTypes.includes(normalizedLeaveType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid leave type",
      });
    }

    const start = new Date(`${startDate}T00:00:00.000Z`);
    const end = new Date(`${endDate}T00:00:00.000Z`);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime())
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid leave dates",
      });
    }

    if (end < start) {
      return res.status(400).json({
        success: false,
        message: "End date cannot be before start date",
      });
    }

    const employee = await prisma.employee.findUnique({
      where: { id: parsedEmployeeId },
    });

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    if (employee.status !== "ACTIVE") {
      return res.status(400).json({
        success: false,
        message: "Leave cannot be created for an inactive employee",
      });
    }

    // Check overlapping pending or approved leaves
    const overlappingLeave = await prisma.leaveRequest.findFirst({
      where: {
        employeeId: parsedEmployeeId,
        status: {
          in: ["PENDING", "APPROVED"],
        },
        startDate: {
          lte: end,
        },
        endDate: {
          gte: start,
        },
      },
    });

    if (overlappingLeave) {
      return res.status(409).json({
        success: false,
        message: "An overlapping pending or approved leave already exists",
      });
    }

    const totalDays = calculateTotalDays(start, end);

    const leave = await prisma.leaveRequest.create({
      data: {
        employeeId: parsedEmployeeId,
        leaveType: normalizedLeaveType,
        startDate: start,
        endDate: end,
        totalDays,
        reason: reason.trim(),
      },
      include: {
        employee: {
          include: {
            department: true,
          },
        },
      },
    });

    res.status(201).json({
      success: true,
      message: "Leave request created successfully",
      leave,
    });
  } catch (error) {
    console.error("Create leave error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create leave request",
    });
  }
};

// APPROVE LEAVE
export const approveLeave = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { adminComment } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid leave ID",
      });
    }

    const existingLeave = await prisma.leaveRequest.findUnique({
      where: { id },
    });

    if (!existingLeave) {
      return res.status(404).json({
        success: false,
        message: "Leave request not found",
      });
    }

    if (existingLeave.status !== "PENDING") {
      return res.status(400).json({
        success: false,
        message: "Only pending leave requests can be approved",
      });
    }

    const conflict = await prisma.leaveRequest.findFirst({
      where: {
        id: { not: id },
        employeeId: existingLeave.employeeId,
        status: "APPROVED",
        startDate: { lte: existingLeave.endDate },
        endDate: { gte: existingLeave.startDate },
      },
    });

    if (conflict) {
      return res.status(409).json({
        success: false,
        message: "Another approved leave overlaps with this request",
      });
    }

    const leave = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status: "APPROVED",
        adminComment: adminComment?.trim() || null,
        reviewedAt: new Date(),
      },
      include: {
        employee: {
          include: {
            department: true,
          },
        },
      },
    });

    res.status(200).json({
      success: true,
      message: "Leave approved successfully",
      leave,
    });
  } catch (error) {
    console.error("Approve leave error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to approve leave",
    });
  }
};

// REJECT LEAVE
export const rejectLeave = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { adminComment } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid leave ID",
      });
    }

    const existingLeave = await prisma.leaveRequest.findUnique({
      where: { id },
    });

    if (!existingLeave) {
      return res.status(404).json({
        success: false,
        message: "Leave request not found",
      });
    }

    if (existingLeave.status !== "PENDING") {
      return res.status(400).json({
        success: false,
        message: "Only pending leave requests can be rejected",
      });
    }

    const leave = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status: "REJECTED",
        adminComment: adminComment?.trim() || null,
        reviewedAt: new Date(),
      },
      include: {
        employee: {
          include: {
            department: true,
          },
        },
      },
    });

    res.status(200).json({
      success: true,
      message: "Leave rejected successfully",
      leave,
    });
  } catch (error) {
    console.error("Reject leave error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to reject leave",
    });
  }
};
