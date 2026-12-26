"""模型注册入口。

**导入本模块即保证 Base.metadata 是完整的。** Alembic 的 env.py 与建表测试都依赖这一点;
漏掉任何一个模型模块,autogenerate 都会认为那张表该被删掉。
"""

from backend.db.models.analysis import NodeAnalysis
from backend.db.models.asset import Asset
from backend.db.models.audit import AgentAuditEvent
from backend.db.models.canvas import Canvas, CanvasContent, CanvasEdge, CanvasNode, GrowthSpace
from backend.db.models.conversation import Conversation, Message
from backend.db.models.diary import Diary, DiaryTag, Tag
from backend.db.models.enums import (
    ACTIVE_QUESTION_STATUSES,
    FROZEN_SESSION_STATUSES,
    PLANNING_LEVEL_ORDER,
    PLANNING_LEVEL_RANK,
    PROVENANCE_SOURCES,
    AgentTraceStep,
    AnalysisFreshness,
    AvailabilitySource,
    BriefStatus,
    ConversationKind,
    ConversationStatus,
    DegradedReason,
    DependencyType,
    ExecutionResult,
    MessageRole,
    ModelSource,
    NodeOrigin,
    NodeRelationType,
    NodeStatus,
    NodeType,
    PlanningLevel,
    Priority,
    ProposalOp,
    ProposalStatus,
    QuestionPresentation,
    QuestionResponseMode,
    QuestionStatus,
    QuestionUserAction,
    ReasoningAction,
    ReasoningLinkType,
    ReasoningNodeStatus,
    ReasoningNodeType,
    ReasoningSessionPhase,
    ReasoningSessionStatus,
    ReasoningSource,
    ReasoningStatus,
    ReasoningTurnAction,
    ResearchCacheStatus,
    RevisionActor,
    RevisionTrigger,
    ScheduledSessionOrigin,
    ScheduledSessionStatus,
    ToolCallStatus,
    WorkspaceStatus,
)
from backend.db.models.event import DomainEvent
from backend.db.models.goal_reasoning import GoalReasoningSession, ReasoningNode, ReasoningNodeLink
from backend.db.models.idempotency import IdempotencyRecord
from backend.db.models.knowledge import KnowledgeLibrary
from backend.db.models.layout import NodePosition, ScopeViewport
from backend.db.models.memory import Memory, MemorySource
from backend.db.models.note import NodeNote
from backend.db.models.personal_plan import PersonalPlan, PlanRelation
from backend.db.models.plan import Dependency, NodeRelation, PlanNode, PlanRevision
from backend.db.models.proposal import Proposal, ProposalDecision, ProposalItem
from backend.db.models.question import AgentQuestion
from backend.db.models.reasoning import ReasoningState, ToolCallRecord
from backend.db.models.reminder import ReminderState
from backend.db.models.research import ResearchCache, ResearchDailyQuota
from backend.db.models.schedule import ExecutionRecord, ScheduleApplication, ScheduledSession
from backend.db.models.user import (
    AuthSession,
    AvailabilityException,
    AvailabilityRule,
    User,
    UserCapacityProfile,
)
from backend.db.models.v1_conversation import V1Conversation, V1Message
from backend.db.models.workspace import PlanningBrief, Workspace

__all__ = [
    # 枚举
    "ACTIVE_QUESTION_STATUSES",
    "FROZEN_SESSION_STATUSES",
    "PLANNING_LEVEL_ORDER",
    "PLANNING_LEVEL_RANK",
    "PROVENANCE_SOURCES",
    "AgentAuditEvent",
    # 表
    "AgentQuestion",
    "AgentTraceStep",
    "AnalysisFreshness",
    "Asset",
    "AuthSession",
    "AvailabilityException",
    "AvailabilityRule",
    "AvailabilitySource",
    "BriefStatus",
    "Canvas",
    "CanvasContent",
    "CanvasEdge",
    "CanvasNode",
    "Conversation",
    "ConversationKind",
    "ConversationStatus",
    "DegradedReason",
    "Dependency",
    "DependencyType",
    "Diary",
    "DiaryTag",
    "DomainEvent",
    "ExecutionRecord",
    "ExecutionResult",
    "GoalReasoningSession",
    "GrowthSpace",
    "IdempotencyRecord",
    "KnowledgeLibrary",
    "Memory",
    "MemorySource",
    "Message",
    "MessageRole",
    "ModelSource",
    "NodeAnalysis",
    "NodeNote",
    "NodeOrigin",
    "NodePosition",
    "NodeRelation",
    "NodeRelationType",
    "NodeStatus",
    "NodeType",
    "PersonalPlan",
    "PlanNode",
    "PlanRelation",
    "PlanRevision",
    "PlanningBrief",
    "PlanningLevel",
    "Priority",
    "Proposal",
    "ProposalDecision",
    "ProposalItem",
    "ProposalOp",
    "ProposalStatus",
    "QuestionPresentation",
    "QuestionResponseMode",
    "QuestionStatus",
    "QuestionUserAction",
    "ReasoningAction",
    "ReasoningLinkType",
    "ReasoningNode",
    "ReasoningNodeLink",
    "ReasoningNodeStatus",
    "ReasoningNodeType",
    "ReasoningSessionPhase",
    "ReasoningSessionStatus",
    "ReasoningSource",
    "ReasoningState",
    "ReasoningStatus",
    "ReasoningTurnAction",
    "ReminderState",
    "ResearchCache",
    "ResearchCacheStatus",
    "ResearchDailyQuota",
    "RevisionActor",
    "RevisionTrigger",
    "ScheduleApplication",
    "ScheduledSession",
    "ScheduledSessionOrigin",
    "ScheduledSessionStatus",
    "ScopeViewport",
    "Tag",
    "ToolCallRecord",
    "ToolCallStatus",
    "User",
    "UserCapacityProfile",
    "V1Conversation",
    "V1Message",
    "Workspace",
    "WorkspaceStatus",
]
