"use client";

/** The chart library with the parts Fusion uses. Loaded on demand by EChart, so pages without a chart never fetch it. */
import * as echarts from "echarts/core";
import { BarChart, LineChart, ScatterChart } from "echarts/charts";
import { AxisPointerComponent, DataZoomComponent, GridComponent, MarkLineComponent, MarkPointComponent, TitleComponent, TooltipComponent } from "echarts/components";
import { LabelLayout } from "echarts/features";
import { SVGRenderer } from "echarts/renderers";

echarts.use([LineChart, BarChart, ScatterChart, AxisPointerComponent, TitleComponent, GridComponent, TooltipComponent, DataZoomComponent, MarkLineComponent, MarkPointComponent, LabelLayout, SVGRenderer]);

export const init = (el: HTMLElement, size?: { width: number; height: number }) => echarts.init(el, undefined, { renderer: "svg", ...size });
export type EChartInstance = echarts.ECharts;
