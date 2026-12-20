import { z } from 'zod';

export const dashboardTrendQuerySchema = z.object({
  groupBy: z.enum(['day', 'week', 'month']).default('day'),
  periods: z.coerce.number().int().min(1).max(366).optional()
}).strict().superRefine((query, context) => {
  const maximumPeriods = {
    day: 366,
    week: 104,
    month: 60
  }[query.groupBy];
  if (query.periods !== undefined && query.periods > maximumPeriods) {
    context.addIssue({
      code: 'custom',
      path: ['periods'],
      message: `periods must not exceed ${maximumPeriods} for ${query.groupBy}`
    });
  }
}).transform(query => ({
  ...query,
  periods: query.periods ?? { day: 30, week: 12, month: 12 }[query.groupBy]
}));

export function validateDashboardTrendQuery(request, response, next) {
  const result = dashboardTrendQuerySchema.safeParse(request.query);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid dashboard trend query',
      details: result.error.issues.map(issue => ({
        field: issue.path.join('.'),
        message: issue.message
      }))
    });
    return;
  }
  request.dashboardTrendQuery = result.data;
  next();
}
