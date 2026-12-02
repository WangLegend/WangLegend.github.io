export const headerLinks = {
  spring: [
    {
      page: "memberships",
      zh: "订阅备忘录",
      en: "Memberships",
    },
    {
      page: "monitor",
      zh: "服务探针",
      en: "Monitor",
    },
    {
      page: "records",
      zh: "唱片架",
      en: "Records",
    },
  ],
  summer: [
    {
      page: "archive",
      zh: "未命名空间",
      en: "Unnamed space",
    },
    {
      page: "photos",
      zh: "影像",
      en: "Photos",
    },
    {
      page: "guestbook",
      zh: "留言",
      en: "Guestbook",
    },
  ],
  autumn: [
    {
      page: "articles",
      zh: "文字",
      en: "Writing",
    },
    {
      page: "knowledge",
      zh: "知识库",
      en: "Knowledge",
    },
    {
      page: "projects",
      zh: "项目",
      en: "Projects",
    },
    {
      page: "friends",
      zh: "友链",
      en: "Friends",
    },
    {
      page: "guestbook",
      zh: "留言",
      en: "Guestbook",
    },
  ],
  winter: [
    {
      page: "notes",
      zh: "碎碎念",
      en: "Journal",
    },
    {
      page: "archive",
      zh: "未命名空间",
      en: "Unnamed space",
    },
    {
      page: "guestbook",
      zh: "留言",
      en: "Guestbook",
    },
  ],
};
export function footerLinks(world) {
  return [
    ...(world === "autumn"
      ? [
          { page: "friends", zh: "友链", en: "Links" },
          { page: "about", zh: "关于", en: "About" },
          { page: "credits", zh: "致谢", en: "Credits" },
          { page: "guide", zh: "说明", en: "Guide" },
          { page: "admin", zh: "管理", en: "Admin" },
        ]
      : []),
    { page: "archive", zh: "未命名空间", en: "Unnamed space" },
    { page: "rss", zh: "RSS", en: "RSS" },
  ];
}
export const pageTitles = {
  records: ["唱片架", "Records"],
  about: ["关于陆循", "About Lu Xun"],
  friends: ["友链", "Links"],
  guestbook: ["留下一点回声", "Leave an echo"],
  notes: ["日子，慢慢写", "A journal, slowly"],
  photos: ["收藏一些光", "A collection of light"],
  articles: ["文字与片刻", "Writing & moments"],
  projects: ["做过的东西", "Projects"],
  archive: ["时间的索引", "Archive"],
  search: ["寻找一段文字", "Search this world"],
  memberships: ["订阅备忘录", "Membership ledger"],
  tools: ["日常工具箱", "Everyday tools"],
  monitor: ["服务探针", "Service monitor"],
  guide: ["站点使用说明", "Site guide"],
  updates: ["更新记录", "Site updates"],
  credits: ["由衷致谢", "Credits"],
};
