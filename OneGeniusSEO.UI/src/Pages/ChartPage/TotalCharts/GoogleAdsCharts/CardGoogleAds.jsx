import React, { useEffect, useState } from "react";
import Loader from "../../../Loader/Loader";
import { FaInfoCircle } from "react-icons/fa";
import { OverlayTrigger, Tooltip } from "react-bootstrap";
import { formatDateLocal } from "../../../../utils/FormatDate";

const GoogleAdsSummary = ({ customerID, startDate, endDate, ApiData }) => {
  const [loading, setLoading] = useState(true);
  const [clicks, setClicks] = useState(0);
  const [conversions, setConversions] = useState(0);
  const [cost, setCost] = useState(0);
  const [costPerConversion, setCostPerConversion] = useState(0);
  const [metricsSummary, setMetricsSummary] = useState(null);
  const [isHidden, setIsHidden] = useState(false); // New state for hiding
  const apibaseurl = import.meta.env.VITE_API_BASE_URL;
  const formattedStart = formatDateLocal(startDate);
  const formattedEnd = formatDateLocal(endDate);
  const token = localStorage.getItem("token");

  const formatPounds = (value) => {
    const num = parseFloat(value);
    if (num >= 1000) return `£${(num / 1000).toFixed(2)}K`;
    return `£${num}`;
  };

  const formatNumber = (value) => {
    if (value === null || value === undefined || value === "-") return "-";
    const n = parseFloat(value);
    if (isNaN(n)) return "-";
    return Number(n).toLocaleString();
  };

  const formatPercentageValue = (value) => {
    if (value === null || value === undefined || isNaN(value)) return "-";
    return parseFloat(value).toFixed(2);
  };

  const getTrendIcon = (percent) => {
    if (percent === null || percent === undefined || isNaN(percent)) return null;
    if (percent > 0) return "↗️";
    if (percent < 0) return "↘️";
    return "➡️";
  };

  const getTrendClass = (percent) => {
    if (percent === null || percent === undefined || isNaN(percent)) return "text-muted";
    if (percent > 0) return "text-success";
    if (percent < 0) return "text-danger";
    return "text-muted";
  };

  const renderTooltip = (text) => <Tooltip id="tooltip">{text}</Tooltip>;

  const prevMonthTooltip = (
    <Tooltip id="prev-month-tooltip">This shows the value for the previous month (or previous period of the same length). The percentage indicates how the current month compares to the last month.</Tooltip>
  );

  const prevYearTooltip = (
    <Tooltip id="prev-year-tooltip">This shows the value for the same month last year. The percentage indicates how the current month compares to the same month in the previous year.</Tooltip>
  );

  const fetchData = async () => {
    setLoading(true);
    setIsHidden(false); // Reset isHidden
    setClicks(0);
    setConversions(0);
    setCost(0);
    setCostPerConversion(0);

    try {
      const response = await fetch(
        `${apibaseurl}/api/${ApiData.apiurl}/${ApiData.url}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            customerID: customerID,
            startDate: formattedStart,
            endDate: formattedEnd,
          }),
        }
      );

      if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);

      const result = await response.json();

      // Check if the API indicates the data should be hidden
      if (
        result.IsSuccess === true &&
        result.Data === null &&
        result.Message === "User wants to hide this API"
      ) {
        setIsHidden(true);
        setLoading(false);
        return;
      }

      // If API returned aggregated metrics shape, use it (preferred)
      if (result?.data?.metrics) {
        const m = result.data.metrics;
        const build = (key) => {
          const entry = m[key] || {};
          return {
            current: entry.current !== undefined ? parseFloat(entry.current) : 0,
            previousPeriod:
              entry.previousPeriod !== undefined
                ? parseFloat(entry.previousPeriod)
                : null,
            previousYear:
              entry.previousYear !== undefined
                ? parseFloat(entry.previousYear)
                : null,
            changeFromPreviousPeriodPercent:
              entry.changeFromPreviousPeriodPercent !== undefined
                ? parseFloat(entry.changeFromPreviousPeriodPercent)
                : null,
            changeFromPreviousYearPercent:
              entry.changeFromPreviousYearPercent !== undefined
                ? parseFloat(entry.changeFromPreviousYearPercent)
                : null,
          };
        };

        const summary = {
          CLICKS: build("CLICKS"),
          CONVERSIONS: build("CONVERSIONS"),
          COST: build("COST"),
          COST_PER_CONVERSION: build("COST_PER_CONVERSION"),
        };

        setMetricsSummary(summary);
        // also set legacy states for compatibility
        setClicks(summary.CLICKS.current);
        setConversions(summary.CONVERSIONS.current);
        setCost(summary.COST.current);
        setCostPerConversion(summary.COST_PER_CONVERSION.current);
      } else if (result?.results?.length > 0) {
        // legacy per-day results aggregation
        let totalClicks = 0;
        let totalConversions = 0;
        let totalCostMicros = 0;

        result.results.forEach((item) => {
          totalClicks += parseInt(item.metrics.clicks || 0);
          totalConversions += parseFloat(item.metrics.conversions || 0);
          totalCostMicros += parseInt(item.metrics.costMicros || 0);
        });

        const costInCurrency = totalCostMicros / 1_000_000;
        const cpc = totalConversions > 0 ? costInCurrency / totalConversions : 0;

        setClicks(totalClicks);
        setConversions(parseFloat(totalConversions.toFixed(2)));
        setCost(costInCurrency);
        setCostPerConversion(parseFloat(cpc.toFixed(2)));
        setMetricsSummary(null);
      }
    } catch (error) {
      console.error("Error fetching Google Ads data:", error);
      setClicks(0);
      setConversions(0);
      setCost(0);
      setCostPerConversion(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (customerID && startDate && endDate) {
      fetchData();
    } else {
      setLoading(false);
      setIsHidden(false);
    }
  }, [customerID, startDate, endDate]);

  // Return null if the component should be hidden
  if (isHidden) return null;

  if (loading) return <Loader />;

  const renderCard = (title, metricObj, isCurrency = false) => (
    <div className="col-12 col-md-3 mb-3">
      <div className="card shadow-sm h-100">
        <div className="card-body d-flex flex-column">
          <div className="d-flex justify-content-between align-items-start mb-2">
            <h6 className="text-muted fw-semibold mb-0">
              {title}
            </h6>
          </div>
          <div
            className="mt-auto text-center fw-bold"
            style={{ fontSize: "35px" }}
          >
            {metricObj
              ? isCurrency
                ? formatPounds(metricObj.current)
                : formatNumber(metricObj.current)
              : isCurrency
              ? formatPounds(0)
              : 0}
          </div>

          {/* Comparison Data */}
          <div className="mt-2">
            <div className="d-flex justify-content-between align-items-center mb-1" style={{ fontSize: '14px' }}>
              <div className="d-flex align-items-center">
                <small className="text-muted me-1">Prev Month:</small>
                <OverlayTrigger placement="top" overlay={prevMonthTooltip}>
                  <span className="text-muted"><FaInfoCircle size={12} /></span>
                </OverlayTrigger>
              </div>
              <small className={getTrendClass(metricObj?.changeFromPreviousPeriodPercent)}>
                {getTrendIcon(metricObj?.changeFromPreviousPeriodPercent)} {metricObj?.changeFromPreviousPeriodPercent == null ? '-' : formatPercentageValue(metricObj.changeFromPreviousPeriodPercent)}%
              </small>
            </div>

            <div className="d-flex justify-content-between align-items-center" style={{ fontSize: '14px' }}>
              <div className="d-flex align-items-center">
                <small className="text-muted me-1">Prev Year:</small>
                <OverlayTrigger placement="top" overlay={prevYearTooltip}>
                  <span className="text-muted"><FaInfoCircle size={12} /></span>
                </OverlayTrigger>
              </div>
              <small className={getTrendClass(metricObj?.changeFromPreviousYearPercent)}>
                {getTrendIcon(metricObj?.changeFromPreviousYearPercent)} {metricObj?.changeFromPreviousYearPercent == null ? '-' : formatPercentageValue(metricObj.changeFromPreviousYearPercent)}%
              </small>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
  // build metric objects for rendering (aggregated if available, otherwise fallback to legacy values)
  const clicksObj = metricsSummary
    ? metricsSummary.CLICKS
    : {
        current: clicks,
        previousPeriod: null,
        previousYear: null,
        changeFromPreviousPeriodPercent: null,
        changeFromPreviousYearPercent: null,
      };

  const conversionsObj = metricsSummary
    ? metricsSummary.CONVERSIONS
    : {
        current: conversions,
        previousPeriod: null,
        previousYear: null,
        changeFromPreviousPeriodPercent: null,
        changeFromPreviousYearPercent: null,
      };

  const costObj = metricsSummary
    ? metricsSummary.COST
    : {
        current: cost,
        previousPeriod: null,
        previousYear: null,
        changeFromPreviousPeriodPercent: null,
        changeFromPreviousYearPercent: null,
      };

  const cpcObj = metricsSummary
    ? metricsSummary.COST_PER_CONVERSION
    : {
        current: costPerConversion,
        previousPeriod: null,
        previousYear: null,
        changeFromPreviousPeriodPercent: null,
        changeFromPreviousYearPercent: null,
      };

  return (
    <div className="row">
      {renderCard("Total Clicks", clicksObj, false)}
      {renderCard("Conversions", conversionsObj, false)}
      {renderCard("Total Spend (£)", costObj, true)}
      {renderCard("Cost / Conversion (£)", cpcObj, true)}
    </div>
  );
};

export default GoogleAdsSummary;