(function () {
  window.HomepageApiConfig = {
    dataSource: "api",
    apiBasePath: "/api",
    baserow: {
      apiBaseUrl: "https://api.baserow.io/api",
      entriesTableId: "",
      profileTableId: "",
      readToken: "",
      writeToken: "",
      fields: {
        title: "title",
        description: "description",
        section: "section",
        date: "date",
        tags: "tags",
        link: "link",
        sortOrder: "sort_order",
        isPublished: "is_published"
      },
      fieldAliases: {
        date: ["date", "Date", "日期"],
        section: ["section", "Section", "状态", "分区"],
        sortOrder: ["sort_order", "sortOrder", "Sort order", "排序"],
        isPublished: ["is_published", "isPublished", "Published", "发布"]
      },
      fieldTypes: {
        section: "single_select",
        date: "date",
        tags: "text",
        link: "url",
        sortOrder: "number",
        isPublished: "boolean"
      }
    },
    localStorageKeys: {
      profile: "dacnote.profile.v1",
      entries: "dacnote.entries.v1"
    }
  };
})();
