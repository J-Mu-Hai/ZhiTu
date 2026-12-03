'use client';

import Link from 'next/link';
import { ArrowUp, Compass, MessageCircle, Sparkles } from 'lucide-react';

/** 全局对话不能借用任意 Workspace Conversation 作为存储桶。 */
export function ConversationHub() {
  return <div className="conversation-hub global-conversation-hub">
    <aside className="hub-list"><header><span className="eyebrow">THINKING TOGETHER</span><h1>对话</h1></header><div className="hub-list-items"><div className="hub-item active"><MessageCircle size={16}/><div><strong>主对话</strong><p>面向你的全局入口</p></div></div></div><footer>空间内的专业规划对话，仍归属于对应成长空间。</footer></aside>
    <section className="hub-thread"><header><div><span className="eyebrow">GLOBAL CONVERSATION</span><div className="hub-thread-heading"><h2>和知途聊聊</h2></div></div></header><div className="global-conversation-empty"><span className="global-conversation-icon"><Sparkles size={23}/></span><h3>全局主对话正在接入</h3><p>当前后端的会话和消息都必须属于一个成长空间。为避免把你的话错误保存到任意目标中，这里暂不接收输入。</p><div><Link className="primary-button" href="/spaces"><Compass size={16}/>进入成长空间对话</Link><span>创建或进入空间后，可使用已有的专业规划对话。</span></div></div><form className="hub-composer" onSubmit={event => event.preventDefault()} aria-label="全局对话输入区"><textarea disabled aria-label="全局对话尚未接入" placeholder="全局对话数据服务接入后，可从这里自然开始交流。" /><button className="send-button" disabled aria-label="全局对话尚未接入"><ArrowUp size={19} /></button></form></section>
  </div>;
}
