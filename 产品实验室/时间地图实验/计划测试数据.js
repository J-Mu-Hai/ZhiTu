/* 由 zhitu_timeline_mock_tasks.json 生成，仅用于 Lab 02 交互测试，不代表真实业务数据。 */
window.__ZHITU_MOCK_TASKS__ = {
  "fixture": "知途时间线交互测试数据",
  "schema_version": "mock-1",
  "is_mock": true,
  "reference_date": "2026-12-05",
  "timezone": "Asia/Shanghai",
  "date_semantics": "日期型 span/window 的 end 为含当天；带时刻 span 的 end 为结束时刻（不含）。point 使用 start，deadline 使用 start 作为截止锚点。window 表示在范围内完成，并非持续占用；unscheduled 不进入日期坐标。",
  "schedule_kinds": {
    "point": "指定日期或时刻",
    "span": "持续时间段（可为活动占用或长期计划跨度，不等同实际投入）",
    "window": "范围内完成，具体执行时间未定",
    "deadline": "截止节点，不代表执行时刻",
    "unscheduled": "暂未安排"
  },
  "tasks": [
    {
      "id": "P01",
      "title": "本科阶段成长计划",
      "description": "",
      "schedule": {
        "kind": "span",
        "start": "2024-09-01",
        "end": "2028-07-01",
        "precision": "day"
      },
      "status": "in_progress",
      "source": "manual",
      "children": [
        {
          "id": "P01-1",
          "title": "大三上学期课程学习",
          "description": "",
          "schedule": {
            "kind": "span",
            "start": "2026-09-01",
            "end": "2027-01-16",
            "precision": "day"
          },
          "status": "in_progress",
          "source": "manual",
          "children": [
            {
              "id": "P01-1-1",
              "title": "计算机网络期末复习",
              "description": "",
              "schedule": {
                "kind": "span",
                "start": "2026-12-05",
                "end": "2026-12-22",
                "precision": "day"
              },
              "status": "pending",
              "source": "manual",
              "children": [
                {
                  "id": "P01-1-1-1",
                  "title": "复习网络层",
                  "description": "",
                  "schedule": {
                    "kind": "point",
                    "start": "2026-12-05",
                    "precision": "day"
                  },
                  "status": "completed",
                  "source": "manual",
                  "children": []
                },
                {
                  "id": "P01-1-1-2",
                  "title": "整理传输层知识",
                  "description": "",
                  "schedule": {
                    "kind": "span",
                    "start": "2026-12-06T14:00:00+08:00",
                    "end": "2026-12-06T16:00:00+08:00",
                    "precision": "minute"
                  },
                  "status": "pending",
                  "source": "manual",
                  "children": []
                },
                {
                  "id": "P01-1-1-3",
                  "title": "完成模拟试卷",
                  "description": "",
                  "schedule": {
                    "kind": "window",
                    "start": "2026-12-07",
                    "end": "2026-12-13",
                    "precision": "day",
                    "period": "week"
                  },
                  "status": "pending",
                  "source": "manual",
                  "children": []
                },
                {
                  "id": "P01-1-1-4",
                  "title": "计算机网络考试",
                  "description": "",
                  "schedule": {
                    "kind": "span",
                    "start": "2026-12-22T09:00:00+08:00",
                    "end": "2026-12-22T11:00:00+08:00",
                    "precision": "minute"
                  },
                  "status": "pending",
                  "source": "manual",
                  "children": []
                }
              ]
            },
            {
              "id": "P01-1-2",
              "title": "通信原理期末复习",
              "description": "",
              "schedule": {
                "kind": "span",
                "start": "2026-12-12",
                "end": "2027-01-08",
                "precision": "day"
              },
              "status": "pending",
              "source": "manual",
              "children": [
                {
                  "id": "P01-1-2-1",
                  "title": "复习数字调制",
                  "description": "",
                  "schedule": {
                    "kind": "point",
                    "start": "2026-12-15",
                    "precision": "day"
                  },
                  "status": "pending",
                  "source": "manual",
                  "children": []
                },
                {
                  "id": "P01-1-2-2",
                  "title": "整理错题",
                  "description": "",
                  "schedule": {
                    "kind": "window",
                    "start": "2026-12-21",
                    "end": "2026-12-27",
                    "precision": "day",
                    "period": "week"
                  },
                  "status": "pending",
                  "source": "manual",
                  "children": []
                },
                {
                  "id": "P01-1-2-3",
                  "title": "通信原理考试",
                  "description": "",
                  "schedule": {
                    "kind": "point",
                    "start": "2027-01-08",
                    "precision": "day"
                  },
                  "status": "pending",
                  "source": "manual",
                  "children": []
                }
              ]
            }
          ]
        },
        {
          "id": "P01-2",
          "title": "升学准备",
          "description": "",
          "schedule": {
            "kind": "span",
            "start": "2027-02-01",
            "end": "2027-10-31",
            "precision": "day"
          },
          "status": "pending",
          "source": "manual",
          "children": [
            {
              "id": "P01-2-1",
              "title": "梳理研究方向",
              "description": "",
              "schedule": {
                "kind": "window",
                "start": "2027-02-01",
                "end": "2027-02-28",
                "precision": "day",
                "period": "month"
              },
              "status": "pending",
              "source": "manual",
              "children": []
            },
            {
              "id": "P01-2-2",
              "title": "准备申请材料",
              "description": "",
              "schedule": {
                "kind": "span",
                "start": "2027-05-01",
                "end": "2027-06-30",
                "precision": "day"
              },
              "status": "pending",
              "source": "manual",
              "children": []
            },
            {
              "id": "P01-2-3",
              "title": "提交申请材料",
              "description": "",
              "schedule": {
                "kind": "deadline",
                "start": "2027-07-15",
                "precision": "day"
              },
              "status": "pending",
              "source": "manual",
              "children": []
            }
          ]
        },
        {
          "id": "P01-3",
          "title": "本科毕业",
          "description": "",
          "schedule": {
            "kind": "point",
            "start": "2028-07-01",
            "precision": "day"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        }
      ]
    },
    {
      "id": "P02",
      "title": "知途第一阶段开发",
      "description": "",
      "schedule": {
        "kind": "span",
        "start": "2026-12-03",
        "end": "2027-01-15",
        "precision": "day"
      },
      "status": "in_progress",
      "source": "manual",
      "children": [
        {
          "id": "P02-1",
          "title": "产品设计",
          "description": "",
          "schedule": {
            "kind": "span",
            "start": "2026-12-03",
            "end": "2026-12-07",
            "precision": "day"
          },
          "status": "in_progress",
          "source": "manual",
          "children": [
            {
              "id": "P02-1-1",
              "title": "确定任务创建交互",
              "description": "",
              "schedule": {
                "kind": "point",
                "start": "2026-12-05",
                "precision": "day"
              },
              "status": "completed",
              "source": "manual",
              "children": []
            },
            {
              "id": "P02-1-2",
              "title": "制作时间线原型",
              "description": "",
              "schedule": {
                "kind": "span",
                "start": "2026-12-05T19:00:00+08:00",
                "end": "2026-12-05T21:00:00+08:00",
                "precision": "minute"
              },
              "status": "pending",
              "source": "manual",
              "children": []
            }
          ]
        },
        {
          "id": "P02-2",
          "title": "数据库设计",
          "description": "",
          "schedule": {
            "kind": "window",
            "start": "2026-12-07",
            "end": "2026-12-13",
            "precision": "day",
            "period": "week"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        },
        {
          "id": "P02-3",
          "title": "核心功能开发",
          "description": "",
          "schedule": {
            "kind": "span",
            "start": "2026-12-10",
            "end": "2027-01-05",
            "precision": "day"
          },
          "status": "pending",
          "source": "manual",
          "children": [
            {
              "id": "P02-3-1",
              "title": "实现任务递归编辑",
              "description": "",
              "schedule": {
                "kind": "point",
                "start": "2026-12-15",
                "precision": "day"
              },
              "status": "pending",
              "source": "manual",
              "children": []
            },
            {
              "id": "P02-3-2",
              "title": "实现时间线缩放",
              "description": "",
              "schedule": {
                "kind": "span",
                "start": "2026-12-16",
                "end": "2026-12-23",
                "precision": "day"
              },
              "status": "pending",
              "source": "manual",
              "children": []
            },
            {
              "id": "P02-3-3",
              "title": "完成前端联调",
              "description": "",
              "schedule": {
                "kind": "window",
                "start": "2026-12-28",
                "end": "2027-01-03",
                "precision": "day",
                "period": "week"
              },
              "status": "pending",
              "source": "manual",
              "children": []
            }
          ]
        },
        {
          "id": "P02-4",
          "title": "第一阶段产品验收",
          "description": "",
          "schedule": {
            "kind": "deadline",
            "start": "2027-01-15",
            "precision": "day"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        }
      ]
    },
    {
      "id": "P03",
      "title": "学习智能体开发",
      "description": "",
      "schedule": {
        "kind": "span",
        "start": "2026-12-01",
        "end": "2027-03-31",
        "precision": "day"
      },
      "status": "pending",
      "source": "ai_collaboration",
      "children": [
        {
          "id": "P03-1",
          "title": "完成工具调用实验",
          "description": "",
          "schedule": {
            "kind": "point",
            "start": "2026-12-17",
            "precision": "day"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        },
        {
          "id": "P03-2",
          "title": "学习上下文管理",
          "description": "",
          "schedule": {
            "kind": "window",
            "start": "2027-01-01",
            "end": "2027-01-31",
            "precision": "day",
            "period": "month"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        },
        {
          "id": "P03-3",
          "title": "实现个人记忆原型",
          "description": "",
          "schedule": {
            "kind": "span",
            "start": "2027-02-01",
            "end": "2027-03-15",
            "precision": "day"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        },
        {
          "id": "P03-4",
          "title": "完成综合实验",
          "description": "",
          "schedule": {
            "kind": "deadline",
            "start": "2027-03-31",
            "precision": "day"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        }
      ]
    },
    {
      "id": "P04",
      "title": "参加创新创业比赛",
      "description": "",
      "schedule": {
        "kind": "span",
        "start": "2026-12-05",
        "end": "2027-01-20",
        "precision": "day"
      },
      "status": "pending",
      "source": "manual",
      "children": [
        {
          "id": "P04-1",
          "title": "阅读比赛通知",
          "description": "",
          "schedule": {
            "kind": "point",
            "start": "2026-12-05",
            "precision": "day"
          },
          "status": "completed",
          "source": "manual",
          "children": []
        },
        {
          "id": "P04-2",
          "title": "寻找团队成员",
          "description": "",
          "schedule": {
            "kind": "window",
            "start": "2026-12-07",
            "end": "2026-12-13",
            "precision": "day",
            "period": "week"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        },
        {
          "id": "P04-3",
          "title": "完成项目方案",
          "description": "",
          "schedule": {
            "kind": "window",
            "start": "2026-12-01",
            "end": "2026-12-31",
            "precision": "day",
            "period": "month"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        },
        {
          "id": "P04-4",
          "title": "提交参赛材料",
          "description": "",
          "schedule": {
            "kind": "deadline",
            "start": "2027-01-20T18:00:00+08:00",
            "precision": "minute"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        }
      ]
    },
    {
      "id": "P05",
      "title": "科研与工程能力长期发展",
      "description": "远期模拟规划，不代表已确定的个人安排。",
      "schedule": {
        "kind": "span",
        "start": "2027-01-01",
        "end": "2032-12-31",
        "precision": "day"
      },
      "status": "pending",
      "source": "manual",
      "children": [
        {
          "id": "P05-1",
          "title": "完成研究生阶段学习",
          "description": "",
          "schedule": {
            "kind": "span",
            "start": "2028-09-01",
            "end": "2031-07-01",
            "precision": "day"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        },
        {
          "id": "P05-2",
          "title": "探索独立科研项目",
          "description": "",
          "schedule": {
            "kind": "window",
            "start": "2031-01-01",
            "end": "2031-12-31",
            "precision": "day",
            "period": "year"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        },
        {
          "id": "P05-3",
          "title": "阶段性职业方向复盘",
          "description": "",
          "schedule": {
            "kind": "point",
            "start": "2032-12-31",
            "precision": "day"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        }
      ]
    },
    {
      "id": "P06",
      "title": "个人长期愿望探索",
      "description": "",
      "schedule": {
        "kind": "window",
        "start": "2030-01-01",
        "end": "2040-12-31",
        "precision": "day",
        "period": "custom"
      },
      "status": "pending",
      "source": "manual",
      "children": [
        {
          "id": "P06-1",
          "title": "探索独立创业机会",
          "description": "",
          "schedule": {
            "kind": "unscheduled"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        },
        {
          "id": "P06-2",
          "title": "规划长途旅行",
          "description": "",
          "schedule": {
            "kind": "unscheduled"
          },
          "status": "pending",
          "source": "manual",
          "children": []
        }
      ]
    },
    {
      "id": "D01",
      "title": "早餐",
      "description": "",
      "schedule": {
        "kind": "span",
        "start": "2026-12-05T08:00:00+08:00",
        "end": "2026-12-05T08:30:00+08:00",
        "precision": "minute"
      },
      "status": "completed",
      "source": "manual",
      "children": []
    },
    {
      "id": "D02",
      "title": "参加专业课",
      "description": "",
      "schedule": {
        "kind": "span",
        "start": "2026-12-05T09:00:00+08:00",
        "end": "2026-12-05T10:30:00+08:00",
        "precision": "minute"
      },
      "status": "completed",
      "source": "manual",
      "children": []
    },
    {
      "id": "D03",
      "title": "回复小组消息",
      "description": "",
      "schedule": {
        "kind": "point",
        "start": "2026-12-05T10:30:00+08:00",
        "precision": "minute"
      },
      "status": "completed",
      "source": "manual",
      "children": []
    },
    {
      "id": "D04",
      "title": "提交课程作业",
      "description": "",
      "schedule": {
        "kind": "deadline",
        "start": "2026-12-05T10:30:00+08:00",
        "precision": "minute"
      },
      "status": "completed",
      "source": "manual",
      "children": []
    },
    {
      "id": "D05",
      "title": "午餐",
      "description": "",
      "schedule": {
        "kind": "span",
        "start": "2026-12-05T12:00:00+08:00",
        "end": "2026-12-05T12:40:00+08:00",
        "precision": "minute"
      },
      "status": "completed",
      "source": "manual",
      "children": []
    },
    {
      "id": "D06",
      "title": "参加实验室会议",
      "description": "",
      "schedule": {
        "kind": "span",
        "start": "2026-12-05T14:00:00+08:00",
        "end": "2026-12-05T15:30:00+08:00",
        "precision": "minute"
      },
      "status": "completed",
      "source": "manual",
      "children": []
    },
    {
      "id": "D07",
      "title": "线上小组讨论",
      "description": "",
      "schedule": {
        "kind": "span",
        "start": "2026-12-05T15:00:00+08:00",
        "end": "2026-12-05T16:00:00+08:00",
        "precision": "minute"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D08",
      "title": "取快递",
      "description": "",
      "schedule": {
        "kind": "point",
        "start": "2026-12-05T17:30:00+08:00",
        "precision": "minute"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D09",
      "title": "购买生活用品",
      "description": "",
      "schedule": {
        "kind": "window",
        "start": "2026-12-05",
        "end": "2026-12-05",
        "precision": "day",
        "period": "day"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D10",
      "title": "写日记",
      "description": "",
      "schedule": {
        "kind": "window",
        "start": "2026-12-05",
        "end": "2026-12-05",
        "precision": "day",
        "period": "day"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D11",
      "title": "观看电影",
      "description": "",
      "schedule": {
        "kind": "point",
        "start": "2026-12-05T22:00:00+08:00",
        "precision": "minute"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D12",
      "title": "整理实验资料",
      "description": "",
      "schedule": {
        "kind": "window",
        "start": "2026-12-07",
        "end": "2026-12-13",
        "precision": "day",
        "period": "week"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D13",
      "title": "参加社团活动",
      "description": "",
      "schedule": {
        "kind": "span",
        "start": "2026-12-09T19:00:00+08:00",
        "end": "2026-12-09T21:00:00+08:00",
        "precision": "minute"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D14",
      "title": "提交实验报告",
      "description": "",
      "schedule": {
        "kind": "deadline",
        "start": "2026-12-11",
        "precision": "day"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D15",
      "title": "和朋友聚餐",
      "description": "",
      "schedule": {
        "kind": "point",
        "start": "2026-12-12T18:00:00+08:00",
        "precision": "minute"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D16",
      "title": "周末散步",
      "description": "",
      "schedule": {
        "kind": "window",
        "start": "2026-12-12",
        "end": "2026-12-13",
        "precision": "day",
        "period": "custom"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D17",
      "title": "阅读一本书",
      "description": "",
      "schedule": {
        "kind": "window",
        "start": "2026-12-01",
        "end": "2026-12-31",
        "precision": "day",
        "period": "month"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D18",
      "title": "跨年聚会",
      "description": "",
      "schedule": {
        "kind": "span",
        "start": "2026-12-31T22:00:00+08:00",
        "end": "2027-01-01T01:00:00+08:00",
        "precision": "minute"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D19",
      "title": "整理个人资料",
      "description": "",
      "schedule": {
        "kind": "unscheduled"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D20",
      "title": "完成年度回顾",
      "description": "",
      "schedule": {
        "kind": "window",
        "start": "2026-01-01",
        "end": "2026-12-31",
        "precision": "day",
        "period": "year"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D21",
      "title": "提交另一份实验报告",
      "description": "",
      "schedule": {
        "kind": "deadline",
        "start": "2026-12-22T09:00:00+08:00",
        "precision": "minute"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D22",
      "title": "寒假旅行",
      "description": "",
      "schedule": {
        "kind": "span",
        "start": "2027-01-23",
        "end": "2027-01-29",
        "precision": "day"
      },
      "status": "pending",
      "source": "manual",
      "children": []
    },
    {
      "id": "D23",
      "title": "阅读一篇论文",
      "description": "",
      "schedule": {
        "kind": "point",
        "start": "2026-11-27",
        "precision": "day"
      },
      "status": "completed",
      "source": "manual",
      "children": []
    },
    {
      "id": "D24",
      "title": "参加讲座",
      "description": "",
      "schedule": {
        "kind": "point",
        "start": "2026-11-30T19:00:00+08:00",
        "precision": "minute"
      },
      "status": "completed",
      "source": "manual",
      "children": []
    }
  ]
};
