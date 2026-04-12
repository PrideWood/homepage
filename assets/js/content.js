(function () {
  window.HomepageContent = {
    profile: {
      name: "Wesley",
      avatar: "profile.jpg",
      tagline: "Go Big or Go Home.",
      bio: "记录 Vibe Coding 的成果。",
      intro: "一个安静的小主页。",
      location: "Xi'an / China",
      links: [
        { label: "数字花园", href: "https://dcbj.online" },
        { label: "哔哩哔哩", href: "https://space.bilibili.com/28065777" },
        { label: "豆瓣", href: "https://www.douban.com/people/PW2018/" },
        { label: "小红书", href: "https://www.xiaohongshu.com/user/profile/5db8680b0000000001000e14" },
        { label: "公众号", href: "https://mp.weixin.qq.com/mp/profile_ext?action=home&__biz=MzI5MzQ5NjE3OA==&scene=124#wechat_redirect" }
      ]
    },

    sections: [
      { id: "want", title: "想做", note: "还在脑海里发酵，先放在这里。" },
      { id: "doing", title: "在做", note: "正在推进，可能缓慢，但仍然算数。" },
      { id: "done", title: "做过", note: "完成过、发布过，或阶段性告一段落。" }
    ],

    entries: [
      {
        id: "want-reading-room",
        title: "做一个私人阅读室页面",
        description: "整理书、电影、文章和摘录，做成更适合自己长期回看的索引。",
        section: "want",
        link: "",
        tags: ["阅读", "索引"],
        date: "2026",
        sortOrder: 10
      },
      {
        id: "want-tiny-tools",
        title: "收集日常小工具",
        description: "把常用脚本、模板和查询入口统一放在一个不打扰人的地方。",
        section: "want",
        link: "",
        tags: ["工具", "整理"],
        date: "",
        sortOrder: 20
      },
      {
        id: "doing-digital-garden",
        title: "数字花园",
        description: "持续整理笔记、主题索引和个人知识库，让内容可以慢慢生长。",
        section: "doing",
        link: "https://dcbj.online",
        tags: ["写作", "知识库"],
        date: "长期",
        sortOrder: 10
      },
      {
        id: "doing-homepage",
        title: "个人主页重建",
        description: "把主页从链接集合改成一张安静、可长期维护的个人记录页。",
        section: "doing",
        link: "",
        tags: ["主页", "前端"],
        date: "Now",
        sortOrder: 20
      },
      {
        id: "done-profile-links",
        title: "公开入口整理",
        description: "把数字花园、豆瓣、视频频道和社交平台入口收拢到一个页面。",
        section: "done",
        link: "",
        tags: ["链接", "主页"],
        date: "2025",
        sortOrder: 10
      },
      {
        id: "done-video-channel",
        title: "视频频道",
        description: "保留一些视频和公开记录，作为文字之外的表达方式。",
        section: "done",
        link: "https://space.bilibili.com/28065777",
        tags: ["视频", "记录"],
        date: "",
        sortOrder: 20
      }
    ]
  };
})();
