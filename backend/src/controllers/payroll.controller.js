import prisma from "../config/prisma.js";

const roundAmount = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;

// GET ALL PAYROLLS
export const getPayrolls = async (req, res) => {
  try {
    const { month, year, status, employeeId } = req.query;

    const where = {};

    if (month) where.month = Number(month);
    if (year) where.year = Number(year);
    if (status) where.status = status.toUpperCase();
    if (employeeId) where.employeeId = Number(employeeId);

    const payrolls = await prisma.payroll.findMany({
      where,
      include: {
        employee: {
          include: { department: true },
        },
      },
      orderBy: [{ year: "desc" }, { month: "desc" }],
    });

    res.status(200).json({
      success: true,
      count: payrolls.length,
      payrolls,
    });
  } catch (error) {
    console.error("Get payrolls error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch payroll records",
    });
  }
};

// GET SINGLE PAYROLL
export const getPayrollById = async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid payroll ID",
      });
    }

    const payroll = await prisma.payroll.findUnique({
      where: { id },
      include: {
        employee: {
          include: { department: true },
        },
      },
    });

    if (!payroll) {
      return res.status(404).json({
        success: false,
        message: "Payroll not found",
      });
    }

    res.status(200).json({ success: true, payroll });
  } catch (error) {
    console.error("Get payroll error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch payroll",
    });
  }
};

// GENERATE MONTHLY PAYROLL
export const generatePayroll = async (req, res) => {
  try {
    const month = Number(req.body.month);
    const year = Number(req.body.year);

    if (
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12 ||
      !Number.isInteger(year) ||
      year < 2000 ||
      year > 2100
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid month and year are required",
      });
    }

    const employees = await prisma.employee.findMany({
      where: { status: "ACTIVE" },
      include: { salaryStructure: true },
    });

    const generated = [];
    const skipped = [];

    for (const employee of employees) {
      const structure = employee.salaryStructure;

      if (!structure) {
        skipped.push({
          employeeId: employee.id,
          employeeName: `${employee.firstName} ${employee.lastName}`,
          reason: "Salary structure not found",
        });
        continue;
      }

      const existing = await prisma.payroll.findUnique({
        where: {
          employeeId_month_year: {
            employeeId: employee.id,
            month,
            year,
          },
        },
      });

      if (existing) {
        skipped.push({
          employeeId: employee.id,
          employeeName: `${employee.firstName} ${employee.lastName}`,
          reason: "Payroll already exists for this month",
        });
        continue;
      }

      const basicSalary = Number(structure.basicSalary);

      const totalAllowances = roundAmount(
        Number(structure.hra) +
          Number(structure.conveyanceAllowance) +
          Number(structure.medicalAllowance) +
          Number(structure.otherAllowance),
      );

      const totalDeductions = roundAmount(
        Number(structure.pfDeduction) + Number(structure.taxDeduction),
      );

      const grossSalary = roundAmount(basicSalary + totalAllowances);
      const netSalary = roundAmount(grossSalary - totalDeductions);

      if (netSalary < 0) {
        skipped.push({
          employeeId: employee.id,
          employeeName: `${employee.firstName} ${employee.lastName}`,
          reason: "Deductions exceed gross salary",
        });
        continue;
      }

      const payroll = await prisma.payroll.create({
        data: {
          employeeId: employee.id,
          month,
          year,
          basicSalary,
          totalAllowances,
          totalDeductions,
          grossSalary,
          netSalary,
          status: "DRAFT",
        },
      });

      generated.push(payroll);
    }

    res.status(201).json({
      success: true,
      message: "Payroll generation completed",
      generatedCount: generated.length,
      skippedCount: skipped.length,
      generated,
      skipped,
    });
  } catch (error) {
    console.error("Generate payroll error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to generate payroll",
    });
  }
};

// APPROVE PAYROLL
export const approvePayroll = async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid payroll ID",
      });
    }

    const payroll = await prisma.payroll.findUnique({
      where: { id },
    });

    if (!payroll) {
      return res.status(404).json({
        success: false,
        message: "Payroll not found",
      });
    }

    if (payroll.status !== "DRAFT") {
      return res.status(400).json({
        success: false,
        message: "Only draft payroll can be approved",
      });
    }

    const updated = await prisma.payroll.update({
      where: { id },
      data: { status: "APPROVED" },
      include: {
        employee: true,
      },
    });

    res.status(200).json({
      success: true,
      message: "Payroll approved successfully",
      payroll: updated,
    });
  } catch (error) {
    console.error("Approve payroll error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to approve payroll",
    });
  }
};

// MARK PAYROLL AS PAID
export const markPayrollPaid = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { paymentDate, paymentMethod, transactionRef } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid payroll ID",
      });
    }

    if (!["BANK_TRANSFER", "CASH", "UPI", "OTHER"].includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Valid payment method is required",
      });
    }

    const existing = await prisma.payroll.findUnique({
      where: { id },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Payroll not found",
      });
    }

    if (existing.status !== "APPROVED") {
      return res.status(400).json({
        success: false,
        message: "Only approved payroll can be marked as paid",
      });
    }

    const date = paymentDate ? new Date(paymentDate) : new Date();

    if (Number.isNaN(date.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment date",
      });
    }

    const updated = await prisma.payroll.update({
      where: { id },
      data: {
        status: "PAID",
        paymentDate: date,
        paymentMethod,
        transactionRef: transactionRef?.trim() || null,
      },
      include: {
        employee: true,
      },
    });

    res.status(200).json({
      success: true,
      message: "Payroll marked as paid successfully",
      payroll: updated,
    });
  } catch (error) {
    console.error("Mark payroll paid error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update payment status",
    });
  }
};
