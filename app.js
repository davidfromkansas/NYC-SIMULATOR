/* NYC Simulator — interactive borough → neighborhood map.
 *
 * Two zoom levels:
 *   "city"    — outlines of all five boroughs (the landing view)
 *   "borough" — one borough enlarged, with its neighborhood outlines
 *
 * A view stack drives the Back button so navigation is reversible.
 */
(function () {
  "use strict";

  const data = window.NYC_DATA;
  if (!data) {
    document.body.innerHTML =
      '<p style="color:#fff;padding:24px">Could not load map data (data.js).</p>';
    return;
  }

  // --- DOM refs ---------------------------------------------------------
  const svgEl = document.getElementById("map");
  const svg = d3.select(svgEl);
  const backBtn = document.getElementById("backBtn");
  const breadcrumb = document.getElementById("breadcrumb");
  const tooltip = document.getElementById("tooltip");
  const titleOverlay = document.getElementById("title-overlay");

  // --- Color palette ----------------------------------------------------
  const BOROUGH_COLORS = {
    Manhattan: "#ff6b6b",
    Brooklyn: "#4ecdc4",
    Queens: "#ffd166",
    Bronx: "#a78bfa",
    "Staten Island": "#56ccf2",
  };
  const FALLBACK = "#7aa2f7";

  // --- Persistent SVG layers -------------------------------------------
  const gBoroughs = svg.append("g").attr("class", "layer-boroughs");
  const gNeighborhoods = svg.append("g").attr("class", "layer-neighborhoods");

  // --- State ------------------------------------------------------------
  let width = 0;
  let height = 0;
  let projection = d3.geoMercator();
  let path = d3.geoPath(projection);
  // Navigation stack. Each entry: { level: "city" } | { level: "borough", borough }
  let stack = [{ level: "city" }];
  let currentScale = 1; // zoom scale of the active borough view

  // ---------------------------------------------------------------------
  function dims() {
    const rect = svgEl.getBoundingClientRect();
    width = Math.max(320, rect.width);
    height = Math.max(320, rect.height);
  }

  // Fit the (fixed) projection to the full city so all views share one
  // coordinate system; we then pan/zoom with a group transform.
  function fitProjection() {
    projection.fitExtent(
      [
        [24, 24],
        [width - 24, height - 24],
      ],
      data.boroughs
    );
    path = d3.geoPath(projection);
  }

  // Compute a [scale, translate] that frames a GeoJSON feature within the
  // viewport, then return the SVG transform string.
  function transformForFeature(feature, pad) {
    const b = path.bounds(feature);
    const dx = b[1][0] - b[0][0];
    const dy = b[1][1] - b[0][1];
    const cx = (b[0][0] + b[1][0]) / 2;
    const cy = (b[0][1] + b[1][1]) / 2;
    const scale = (pad || 0.9) * Math.min(width / dx, height / dy);
    const tx = width / 2 - scale * cx;
    const ty = height / 2 - scale * cy;
    currentScale = scale;
    return `translate(${tx},${ty}) scale(${scale})`;
  }

  const identityTransform = "translate(0,0) scale(1)";

  // --- Tooltip ----------------------------------------------------------
  function showTip(html, evt) {
    tooltip.innerHTML = html;
    tooltip.hidden = false;
    const stageRect = document.getElementById("stage").getBoundingClientRect();
    tooltip.style.left = evt.clientX - stageRect.left + "px";
    tooltip.style.top = evt.clientY - stageRect.top + "px";
  }
  function hideTip() {
    tooltip.hidden = true;
  }

  // --- Breadcrumb / chrome ---------------------------------------------
  function renderChrome() {
    const top = stack[stack.length - 1];
    backBtn.hidden = stack.length <= 1;

    const parts = ['<span class="crumb">New York City</span>'];
    if (top.level === "borough") {
      parts[0] = '<span class="crumb">New York City</span>';
      parts.push('<span class="sep">/</span>');
      parts.push(`<span class="crumb current">${top.borough}</span>`);
    } else {
      parts[0] = '<span class="crumb current">New York City</span>';
    }
    breadcrumb.innerHTML = parts.join("");

    titleOverlay.classList.toggle("hidden", top.level !== "city");
    titleOverlay.querySelector("h1").textContent =
      top.level === "borough" ? top.borough : "New York City";
  }

  // --- City view: all five boroughs ------------------------------------
  function drawCity(animate) {
    const sel = gBoroughs
      .selectAll("path.region")
      .data(data.boroughs.features, (d) => d.properties.id);

    sel
      .enter()
      .append("path")
      .attr("class", "region borough")
      .attr("d", path)
      .attr("fill", (d) => BOROUGH_COLORS[d.properties.name] || FALLBACK)
      .attr("fill-opacity", 0.82)
      .on("mousemove", (e, d) => showTip(d.properties.name, e))
      .on("mouseleave", hideTip)
      .on("click", (e, d) => {
        e.stopPropagation();
        enterBorough(d);
      });

    sel.attr("d", path); // keep paths correct after resize

    // Borough labels
    const labels = gBoroughs
      .selectAll("text.region-label")
      .data(data.boroughs.features, (d) => d.properties.id);
    labels
      .enter()
      .append("text")
      .attr("class", "region-label")
      .merge(labels)
      .attr("transform", (d) => `translate(${path.centroid(d)})`)
      .text((d) => d.properties.name);
  }

  // --- Borough view: neighborhoods of one borough ----------------------
  function drawNeighborhoods(boroughName) {
    const fc = data.neighborhoods[boroughName];
    const features = (fc && fc.features) || [];
    const base = BOROUGH_COLORS[boroughName] || FALLBACK;
    const color = d3
      .scaleSequential()
      .domain([0, Math.max(1, features.length - 1)])
      .interpolator((t) => d3.interpolateLab(d3.color(base).brighter(1.1), d3.color(base).darker(1.2))(t));

    gNeighborhoods.selectAll("*").remove();

    gNeighborhoods
      .selectAll("path.region")
      .data(features)
      .enter()
      .append("path")
      .attr("class", "region neighborhood")
      .attr("d", path)
      .attr("fill", (d, i) => color(i))
      .attr("fill-opacity", 0.9)
      .attr("vector-effect", "non-scaling-stroke")
      .on("mousemove", (e, d) => showTip(d.properties.name, e))
      .on("mouseleave", hideTip);

    // Neighborhood labels — only for polygons big enough on screen to hold
    // text; every neighborhood still names itself via the hover tooltip.
    const minLabelArea = 2200; // px² in screen space after zoom
    const labelable = features.filter(
      (d) => path.area(d) * currentScale * currentScale >= minLabelArea
    );
    gNeighborhoods
      .selectAll("text.region-label")
      .data(labelable)
      .enter()
      .append("text")
      .attr("class", "region-label small")
      .attr("transform", (d) => `translate(${path.centroid(d)})`)
      .attr("opacity", 0.95)
      .text((d) => d.properties.name);
  }

  // --- Transitions between views ---------------------------------------
  function applyView(top, animate) {
    const dur = animate ? 750 : 0;

    if (top.level === "city") {
      // Zoom group back to identity, restore boroughs, drop neighborhoods.
      gBoroughs.classed("zoomed", false);
      gBoroughs
        .selectAll("path.region")
        .classed("dim", false)
        .transition()
        .duration(dur)
        .attr("fill-opacity", 0.82);
      gBoroughs.selectAll("text.region-label").transition().duration(dur).attr("opacity", 0.95);

      gNeighborhoods.transition().duration(dur).attr("opacity", 0).attr("transform", identityTransform);
      gBoroughs.transition().duration(dur).attr("transform", identityTransform);

      setTimeout(() => gNeighborhoods.selectAll("*").remove(), dur);
    } else {
      // Borough view: frame the selected borough, fade siblings, show hoods.
      const feature = data.boroughs.features.find((f) => f.properties.name === top.borough);
      const tf = transformForFeature(feature, 0.92);

      gBoroughs
        .selectAll("path.region")
        .classed("dim", (d) => d.properties.name !== top.borough)
        .transition()
        .duration(dur)
        .attr("fill-opacity", (d) => (d.properties.name === top.borough ? 0.0 : 0.18));
      gBoroughs
        .selectAll("text.region-label")
        .transition()
        .duration(dur / 2)
        .attr("opacity", 0);

      gBoroughs.transition().duration(dur).attr("transform", tf);

      // Draw neighborhoods, then fade the whole layer in as the zoom settles.
      drawNeighborhoods(top.borough);
      gNeighborhoods.attr("transform", tf).attr("opacity", 0);
      gNeighborhoods.transition().duration(dur || 1).attr("opacity", 1);
    }
  }

  // --- Navigation actions ----------------------------------------------
  function enterBorough(d) {
    hideTip();
    stack.push({ level: "borough", borough: d.properties.name });
    renderChrome();
    applyView(stack[stack.length - 1], true);
  }

  function goBack() {
    if (stack.length <= 1) return;
    hideTip();
    stack.pop();
    renderChrome();
    applyView(stack[stack.length - 1], true);
  }

  backBtn.addEventListener("click", goBack);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" || e.key === "Backspace") goBack();
  });

  // --- Resize -----------------------------------------------------------
  function rerender() {
    dims();
    svg.attr("viewBox", `0 0 ${width} ${height}`);
    fitProjection();
    drawCity(false);
    // Re-apply current view without animation so geometry stays correct.
    const top = stack[stack.length - 1];
    if (top.level === "borough") {
      const feature = data.boroughs.features.find((f) => f.properties.name === top.borough);
      const tf = transformForFeature(feature, 0.92);
      gBoroughs.attr("transform", tf);
      gNeighborhoods.attr("transform", tf).attr("opacity", 1);
      gBoroughs.selectAll("path.region").attr("d", path).classed("dim", (d) => d.properties.name !== top.borough)
        .attr("fill-opacity", (d) => (d.properties.name === top.borough ? 0.0 : 0.18));
      drawNeighborhoods(top.borough);
    } else {
      gBoroughs.attr("transform", identityTransform);
      gNeighborhoods.attr("transform", identityTransform);
    }
    renderChrome();
  }

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(rerender, 150);
  });

  // --- Boot -------------------------------------------------------------
  dims();
  svg.attr("viewBox", `0 0 ${width} ${height}`);
  fitProjection();
  drawCity(false);
  renderChrome();

  // Optional deep link: ?borough=Manhattan opens that borough directly.
  const requested = new URLSearchParams(location.search).get("borough");
  if (requested) {
    const match = data.boroughs.features.find(
      (f) => f.properties.name.toLowerCase() === requested.toLowerCase()
    );
    if (match) {
      stack.push({ level: "borough", borough: match.properties.name });
      renderChrome();
      applyView(stack[stack.length - 1], false);
    }
  }
})();
