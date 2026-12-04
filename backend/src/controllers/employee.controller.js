import prisma from "../config/prisma.js";

// GET: All employees
export async function getEmployees(req, res) {
  try {
    const { search, status, departmentId } = req.query;

    const employees = await prisma.employee.findMany({
      where: {
        ...(status && { status }),
        ...(departmentId && {
          departmentId: Number(departmentId),
        }),
        ...(search && {
          OR: [
            { firstName: { contains: search } },
            { lastName: { contains: search } },
            { email: { contains: search } },
            { employeeCode: { contains: search } },
          ],
        }),
      },
      include: {
        department: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.status(200).json({
      success: true,
      count: employees.length,
      employees,
    });
  } catch (error) {
    console.error("Get employees error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch employees",
    });
  }
}

// GET: Single employee
export async function getEmployeeById(req, res) {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    const employee = await prisma.employee.findUnique({
      where: { id },
      include: {
        department: true,
        user: {
          select: {
            id: true,
            email: true,
            role: true,
            isActive: true,
          },
        },
      },
    });

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    res.status(200).json({
      success: true,
      employee,
    });
  } catch (error) {
    console.error("Get employee error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch employee",
    });
  }
}

// POST: Create employee
export async function createEmployee(req, res) {
  try {
    const {
      employeeCode,
      firstName,
      lastName,
      email,
      phone,
      designation,
      joiningDate,
      employmentType,
      status,
      departmentId,
    } = req.body;

    if (
      !employeeCode?.trim() ||
      !firstName?.trim() ||
      !lastName?.trim() ||
      !email?.trim() ||
      !designation?.trim() ||
      !joiningDate
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required employee details",
      });
    }

    const parsedDate = new Date(joiningDate);

    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid joining date",
      });
    }

    const parsedDepartmentId =
      departmentId === "" || departmentId == null ? null : Number(departmentId);

    if (
      parsedDepartmentId !== null &&
      (!Number.isInteger(parsedDepartmentId) || parsedDepartmentId <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid department ID",
      });
    }

    const employee = await prisma.employee.create({
      data: {
        employeeCode: employeeCode.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone?.trim() || null,
        designation: designation.trim(),
        joiningDate: parsedDate,
        employmentType: employmentType || "FULL_TIME",
        status: status || "ACTIVE",
        departmentId: parsedDepartmentId,
      },
      include: {
        department: true,
      },
    });

    res.status(201).json({
      success: true,
      message: "Employee created successfully",
      employee,
    });
  } catch (error) {
    console.error("Create employee error:", error);

    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Employee code or email already exists",
      });
    }

    if (error.code === "P2003" || error.code === "P2025") {
      return res.status(400).json({
        success: false,
        message: "Invalid department or related record",
      });
    }

    res.status(500).json({
      success: false,
      message: "Failed to create employee",
    });
  }
}

// PUT: Update employee
export async function updateEmployee(req, res) {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    const {
      employeeCode,
      firstName,
      lastName,
      email,
      phone,
      designation,
      joiningDate,
      employmentType,
      status,
      departmentId,
    } = req.body;

    const data = {};

    if (employeeCode !== undefined) data.employeeCode = employeeCode.trim();
    if (firstName !== undefined) data.firstName = firstName.trim();
    if (lastName !== undefined) data.lastName = lastName.trim();
    if (email !== undefined) data.email = email.trim().toLowerCase();
    if (phone !== undefined) data.phone = phone?.trim() || null;
    if (designation !== undefined) data.designation = designation.trim();
    if (employmentType !== undefined) data.employmentType = employmentType;
    if (status !== undefined) data.status = status;

    if (joiningDate !== undefined) {
      const parsedDate = new Date(joiningDate);

      if (Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid joining date",
        });
      }

      data.joiningDate = parsedDate;
    }

    if (departmentId !== undefined) {
      const parsedId =
        departmentId === "" || departmentId === null
          ? null
          : Number(departmentId);

      if (parsedId !== null && (!Number.isInteger(parsedId) || parsedId <= 0)) {
        return res.status(400).json({
          success: false,
          message: "Invalid department ID",
        });
      }

      data.departmentId = parsedId;
    }

    const employee = await prisma.employee.update({
      where: { id },
      data,
      include: {
        department: true,
      },
    });

    res.status(200).json({
      success: true,
      message: "Employee updated successfully",
      employee,
    });
  } catch (error) {
    console.error("Update employee error:", error);

    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Employee code or email already exists",
      });
    }

    if (error.code === "P2003") {
      return res.status(400).json({
        success: false,
        message: "Invalid department",
      });
    }

    res.status(500).json({
      success: false,
      message: "Failed to update employee",
    });
  }
}

// DELETE: Employee
export async function deleteEmployee(req, res) {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    await prisma.employee.delete({
      where: { id },
    });

    res.status(200).json({
      success: true,
      message: "Employee deleted successfully",
    });
  } catch (error) {
    console.error("Delete employee error:", error);

    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    res.status(500).json({
      success: false,
      message: "Failed to delete employee",
    });
  }
}
