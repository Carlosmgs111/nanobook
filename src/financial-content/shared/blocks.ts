import type { ComponentBlockDefinition } from "../../rendering/shared";
import { financialBlockProps } from "./components/financialBlockProps";
import { companyProfileSchema } from "./schemas/CompanyProfile.schema";
import { financialChartSchema } from "./schemas/FinancialChart.schema";
import { financialMetricsSchema } from "./schemas/FinancialMetrics.schema";
import { financialNewsSchema } from "./schemas/FinancialNews.schema";
import { financialSourcesSchema } from "./schemas/FinancialSources.schema";
import { priceChartProps } from "./schemas/PriceChart.schema";

const components = "/src/financial-content/browser/components";

/**
 * Bloques que aporta `financial-content`. Son datos puros (rutas y esquemas, sin
 * importar ningún componente) para que también los cargue el Worker de la vista
 * previa. `application` los registra en `rendering`.
 */
export const financialBlocks: readonly ComponentBlockDefinition[] = [
  {
    name: "company-profile",
    component: `${components}/CompanyProfile/CompanyProfile.astro`,
    props: financialBlockProps("company-profile", companyProfileSchema),
  },
  {
    name: "financial-chart",
    component: `${components}/FinancialChart/FinancialChart.astro`,
    props: financialBlockProps("financial-chart", financialChartSchema),
  },
  {
    name: "financial-metrics",
    component: `${components}/FinancialMetrics/FinancialMetrics.astro`,
    props: financialBlockProps("financial-metrics", financialMetricsSchema),
  },
  {
    name: "financial-news",
    component: `${components}/FinancialNews/FinancialNews.astro`,
    props: financialBlockProps("financial-news", financialNewsSchema),
  },
  {
    name: "financial-sources",
    component: `${components}/FinancialSources/FinancialSources.astro`,
    props: financialBlockProps("financial-sources", financialSourcesSchema),
  },
  {
    name: "price-chart",
    component: `${components}/PriceChart/PriceChart.astro`,
    props: priceChartProps,
  },
];
