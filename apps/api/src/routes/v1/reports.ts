import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  gatherReportData,
  generateCsv,
  generatePdfStream,
  type ReportFormat,
  type ReportType,
} from "../../services/reports.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const orgParams = z.object({ orgId: z.string().uuid() });

const exportBody = z.object({
  type: z.enum(["executive_summary", "project_detail", "agent_performance"]),
  format: z.enum(["pdf", "csv"]),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  projectId: z.string().uuid().optional(),
  agentId: z.string().uuid().optional(),
  metrics: z.array(z.string()).optional(),
});

router.use(authenticate);

router.get(
  "/organisations/:orgId/reports",
  validate({ params: orgParams }),
  tenantContext,
  async (_req: Request, res: Response) => {
    res.json({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  },
);

router.post(
  "/organisations/:orgId/reports/export",
  validate({ params: orgParams, body: exportBody }),
  tenantContext,
  auditWrite("report", "export"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { type, format, from, to, projectId, agentId, metrics } = exportBody.parse(req.body);

    const data = await gatherReportData({
      organisationId: orgId,
      type: type as ReportType,
      format: format as ReportFormat,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      projectId,
      agentId,
      metrics,
    });

    if (format === "csv") {
      const csv = generateCsv(data);
      const filename = `report-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.send(csv);
      return;
    }

    const filename = `report-${type}-${new Date().toISOString().slice(0, 10)}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    const stream = generatePdfStream(data);
    stream.pipe(res);
  },
);

router.post(
  "/organisations/:orgId/reports/preview",
  validate({ params: orgParams, body: exportBody }),
  tenantContext,
  auditWrite("report", "preview"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { type, format, from, to, projectId, agentId, metrics } = exportBody.parse(req.body);

    const data = await gatherReportData({
      organisationId: orgId,
      type: type as ReportType,
      format: format as ReportFormat,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      projectId,
      agentId,
      metrics,
    });

    res.json(data);
  },
);

export default router;
