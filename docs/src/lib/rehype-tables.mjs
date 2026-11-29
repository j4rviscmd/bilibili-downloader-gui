/**
 * Sätteri hast plugin that wraps every <table> in a named, focusable scroll region.
 *
 * Why: a wide table must scroll inside its own box instead of overflowing the
 * viewport, and `tabindex="0"` is what makes that box keyboard-scrollable.
 * The region is named through the single sr-only `#table-scroll-label` that
 * GuideArticle.astro renders before the article body.
 *
 * Registered in astro.config.mjs as `processor: satteri({ hastPlugins: [...] })`:
 * Sätteri is Astro 7's default Markdown processor, and `markdown.rehypePlugins`
 * would require installing `@astrojs/markdown-remark`.
 */
export default {
  name: "table-scroll",
  element: {
    filter: ["table"],
    visit(table, ctx) {
      ctx.wrapNode(table, {
        type: "element",
        tagName: "div",
        properties: {
          className: ["table-scroll"],
          tabIndex: 0,
          role: "region",
          ariaLabelledBy: "table-scroll-label",
        },
        children: [],
      });
    },
  },
};
