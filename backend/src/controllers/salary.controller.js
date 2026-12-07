import prisma from "../config/prisma.js";

const toAmount = (value) => {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
};

// GET ALL SALARY STRUCTURES
export const getSalaryStructures = async (req, res) => {
  try {
    const structures = await prisma.salaryStructure.findMany({
      include: {
        employee: {
          include: {
            department: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({
      success: true,
      count: structures.length,
      structures,
    });
  } catch (error) {
    console.error("Get salary structures error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch salary structures",
    });
  }
};

// CREATE SALARY STRUCTURE
export const createSalaryStructure = async (req, res) => {
  try {
    const {
      employeeId,
      basicSalary,
      hra = 0,
      conveyanceAllowance = 0,
      medicalAllowance = 0,
      otherAllowance = 0,
      pfDeduction = 0,
      taxDeduction = 0,
      effectiveFrom,
    } = req.body;

    const parsedEmployeeId = Number(employeeId);

    if (!Number.isInteger(parsedEmployeeId) || parsedEmployeeId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid employee is required",
      });
    }

    const amounts = {
      basicSalary: toAmount(basicSalary),
      hra: toAmount(hra),
      conveyanceAllowance: toAmount(conveyanceAllowance),
      medicalAllowance: toAmount(medicalAllowance),
      otherAllowance: toAmount(otherAllowance),
      pfDeduction: toAmount(pfDeduction),
      taxDeduction: toAmount(taxDeduction),
    };

    if (Object.values(amounts).some((value) => value === null)) {
      return res.status(400).json({
        success: false,
        message: "Salary amounts must be valid non-negative numbers",
      });
    }

    if (amounts.basicSalary <= 0) {
      return res.status(400).json({
        success: false,
        message: "Basic salary must be greater than zero",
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

    const existing = await prisma.salaryStructure.findUnique({
      where: { employeeId: parsedEmployeeId },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Salary structure already exists for this employee",
      });
    }

    const structure = await prisma.salaryStructure.create({
      data: {
        employeeId: parsedEmployeeId,
        ...amounts,
        ...(effectiveFrom && {
          effectiveFrom: new Date(`${effectiveFrom}T00:00:00.000Z`),
        }),
      },
      include: {
        employee: {
          include: { department: true },
        },
      },
    });

    res.status(201).json({
      success: true,
      message: "Salary structure created successfully",
      structure,
    });
  } catch (error) {
    console.error("Create salary structure error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create salary structure",
    });
  }
};

// UPDATE SALARY STRUCTURE
export const updateSalaryStructure = async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid salary structure ID",
      });
    }

    const existing = await prisma.salaryStructure.findUnique({
      where: { id },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Salary structure not found",
      });
    }

    const fields = [
      "basicSalary",
      "hra",
      "conveyanceAllowance",
      "medicalAllowance",
      "otherAllowance",
      "pfDeduction",
      "taxDeduction",
    ];

    const data = {};

    for (const field of fields) {
      if (req.body[field] !== undefined) {
        const amount = toAmount(req.body[field]);

        if (amount === null) {
          return res.status(400).json({
            success: false,
            message: `Invalid amount for ${field}`,
          });
        }

        data[field] = amount;
      }
    }

    if (data.basicSalary !== undefined && data.basicSalary <= 0) {
      return res.status(400).json({
        success: false,
        message: "Basic salary must be greater than zero",
      });
    }

    if (req.body.effectiveFrom !== undefined) {
      const date = new Date(`${req.body.effectiveFrom}T00:00:00.000Z`);

      if (Number.isNaN(date.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid effective date",
        });
      }

      data.effectiveFrom = date;
    }

    const structure = await prisma.salaryStructure.update({
      where: { id },
      data,
      include: {
        employee: {
          include: { department: true },
        },
      },
    });

    res.status(200).json({
      success: true,
      message: "Salary structure updated successfully",
      structure,
    });
  } catch (error) {
    console.error("Update salary structure error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update salary structure",
    });
  }
};
