import prisma from "../config/prisma.js";

const validStatuses = ["PRESENT", "ABSENT", "HALF_DAY", "LEAVE"];

const getDateRange = (dateString) => {
  const date = dateString
    ? new Date(`${dateString}T00:00:00.000Z`)
    : new Date();

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const start = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );

  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);

  return { start, end };
};

// GET ALL ATTENDANCE
export const getAttendance = async (req, res) => {
  try {
    const { date, departmentId, status, search } = req.query;

    const range = getDateRange(date);

    if (!range) {
      return res.status(400).json({
        success: false,
        message: "Invalid date format.",
      });
    }

    const where = {
      date: {
        gte: range.start,
        lt: range.end,
      },
    };

    if (status) {
      if (!validStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid attendance status.",
        });
      }

      where.status = status;
    }

    if (departmentId) {
      const parsedDepartmentId = Number(departmentId);

      if (!Number.isInteger(parsedDepartmentId) || parsedDepartmentId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid department ID.",
        });
      }

      where.employee = {
        departmentId: parsedDepartmentId,
      };
    }

    if (search?.trim()) {
      where.employee = {
        ...(where.employee || {}),
        OR: [
          { firstName: { contains: search.trim() } },
          { lastName: { contains: search.trim() } },
          { employeeCode: { contains: search.trim() } },
          { email: { contains: search.trim() } },
        ],
      };
    }

    const attendance = await prisma.attendance.findMany({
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

    return res.status(200).json({
      success: true,
      count: attendance.length,
      attendance,
    });
  } catch (error) {
    console.error("Get attendance error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch attendance.",
    });
  }
};

// MARK ATTENDANCE
export const markAttendance = async (req, res) => {
  try {
    const { employeeId, date, status, notes, checkIn, checkOut } = req.body;

    const parsedEmployeeId = Number(employeeId);

    if (!Number.isInteger(parsedEmployeeId) || parsedEmployeeId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid employee ID is required.",
      });
    }

    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Valid attendance status is required.",
      });
    }

    const range = getDateRange(date);

    if (!range) {
      return res.status(400).json({
        success: false,
        message: "Invalid date format.",
      });
    }

    const employee = await prisma.employee.findUnique({
      where: { id: parsedEmployeeId },
    });

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found.",
      });
    }

    const parseTime = (value) => {
      if (!value) return null;

      const parsed = new Date(value);

      if (Number.isNaN(parsed.getTime())) {
        throw new Error("Invalid check-in or check-out time.");
      }

      return parsed;
    };

    const parsedCheckIn = parseTime(checkIn);
    const parsedCheckOut = parseTime(checkOut);

    if (
      parsedCheckIn &&
      (parsedCheckIn < range.start || parsedCheckIn >= range.end)
    ) {
      return res.status(400).json({
        success: false,
        message: "Check-in must belong to the selected attendance date.",
      });
    }

    if (
      parsedCheckOut &&
      (parsedCheckOut < range.start || parsedCheckOut >= range.end)
    ) {
      return res.status(400).json({
        success: false,
        message: "Check-out must belong to the selected attendance date.",
      });
    }

    if (parsedCheckIn && parsedCheckOut && parsedCheckOut <= parsedCheckIn) {
      return res.status(400).json({
        success: false,
        message: "Check-out must be after check-in.",
      });
    }

    const attendance = await prisma.attendance.create({
      data: {
        employeeId: parsedEmployeeId,
        date: range.start,
        status,
        notes: notes?.trim() || null,
        checkIn: parsedCheckIn,
        checkOut: parsedCheckOut,
      },
      include: {
        employee: {
          include: {
            department: true,
          },
        },
      },
    });

    return res.status(201).json({
      success: true,
      message: "Attendance marked successfully.",
      attendance,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Attendance already exists for this employee on this date.",
      });
    }

    console.error("Mark attendance error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Failed to mark attendance.",
    });
  }
};

// CHECK IN
export const checkIn = async (req, res) => {
  try {
    const { employeeId, date } = req.body;
    const parsedEmployeeId = Number(employeeId);
    const range = getDateRange(date);

    if (
      !Number.isInteger(parsedEmployeeId) ||
      parsedEmployeeId <= 0 ||
      !range
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid employee ID and date are required.",
      });
    }

    const employee = await prisma.employee.findUnique({
      where: { id: parsedEmployeeId },
    });

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found.",
      });
    }

    const now = new Date();

    if (now < range.start || now >= range.end) {
      return res.status(400).json({
        success: false,
        message: "Check-in is allowed only for the current date.",
      });
    }

    const attendance = await prisma.attendance.upsert({
      where: {
        employeeId_date: {
          employeeId: parsedEmployeeId,
          date: range.start,
        },
      },
      create: {
        employeeId: parsedEmployeeId,
        date: range.start,
        checkIn: now,
        status: "PRESENT",
      },
      update: {},
    });

    if (!attendance.checkIn) {
      const updated = await prisma.attendance.update({
        where: { id: attendance.id },
        data: { checkIn: now, status: "PRESENT" },
      });

      return res.status(200).json({
        success: true,
        message: "Check-in recorded successfully.",
        attendance: updated,
      });
    }

    if (attendance.checkIn.getTime() !== now.getTime()) {
      return res.status(409).json({
        success: false,
        message: "Employee has already checked in.",
      });
    }

    return res.status(201).json({
      success: true,
      message: "Check-in recorded successfully.",
      attendance,
    });
  } catch (error) {
    console.error("Check-in error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to record check-in.",
    });
  }
};

// CHECK OUT
export const checkOut = async (req, res) => {
  try {
    const { employeeId, date } = req.body;
    const parsedEmployeeId = Number(employeeId);
    const range = getDateRange(date);

    if (
      !Number.isInteger(parsedEmployeeId) ||
      parsedEmployeeId <= 0 ||
      !range
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid employee ID and date are required.",
      });
    }

    const attendance = await prisma.attendance.findUnique({
      where: {
        employeeId_date: {
          employeeId: parsedEmployeeId,
          date: range.start,
        },
      },
    });

    if (!attendance || !attendance.checkIn) {
      return res.status(400).json({
        success: false,
        message: "Employee has not checked in.",
      });
    }

    if (attendance.checkOut) {
      return res.status(409).json({
        success: false,
        message: "Employee has already checked out.",
      });
    }

    const now = new Date();

    if (now < range.start || now >= range.end || now <= attendance.checkIn) {
      return res.status(400).json({
        success: false,
        message: "Invalid check-out time.",
      });
    }

    const updated = await prisma.attendance.update({
      where: { id: attendance.id },
      data: { checkOut: now },
    });

    return res.status(200).json({
      success: true,
      message: "Check-out recorded successfully.",
      attendance: updated,
    });
  } catch (error) {
    console.error("Check-out error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to record check-out.",
    });
  }
};

// UPDATE ATTENDANCE
export const updateAttendance = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status, notes, checkIn, checkOut } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid attendance ID.",
      });
    }

    if (status !== undefined && !validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid attendance status.",
      });
    }

    const existing = await prisma.attendance.findUnique({
      where: { id },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Attendance record not found.",
      });
    }

    const data = {};

    if (status !== undefined) data.status = status;
    if (notes !== undefined) data.notes = notes?.trim() || null;

    const parseOptionalTime = (value) => {
      if (value === null || value === "") return null;

      const parsed = new Date(value);

      if (Number.isNaN(parsed.getTime())) {
        throw new Error("Invalid attendance time.");
      }

      return parsed;
    };

    if (checkIn !== undefined) data.checkIn = parseOptionalTime(checkIn);
    if (checkOut !== undefined) data.checkOut = parseOptionalTime(checkOut);

    const finalCheckIn = data.checkIn ?? existing.checkIn;
    const finalCheckOut = data.checkOut ?? existing.checkOut;

    if (finalCheckIn && finalCheckOut && finalCheckOut <= finalCheckIn) {
      return res.status(400).json({
        success: false,
        message: "Check-out must be after check-in.",
      });
    }

    const updated = await prisma.attendance.update({
      where: { id },
      data,
      include: {
        employee: {
          include: {
            department: true,
          },
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: "Attendance updated successfully.",
      attendance: updated,
    });
  } catch (error) {
    console.error("Update attendance error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Failed to update attendance.",
    });
  }
};
