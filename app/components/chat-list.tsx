import DeleteIcon from "../icons/delete.svg";
import AddIcon from "../icons/add.svg";

import styles from "./home.module.scss";
import {
  DragDropContext,
  Droppable,
  Draggable,
  OnDragEndResponder,
} from "@hello-pangea/dnd";

import { DEFAULT_TOPIC, useChatStore, ChatSession } from "../store";

import Locale from "../locales";
import { useLocation, useNavigate } from "react-router-dom";
import { Path } from "../constant";
import { MaskAvatar } from "./mask";
import { Mask } from "../store/mask";
import { useRef, useEffect, useMemo, useState } from "react";
import { showConfirm } from "./ui-lib";
import { useMobileScreen } from "../utils";
import clsx from "clsx";

function getMaskGroupKey(mask: Mask): string {
  const isUnnamedBlank =
    (!mask.name || mask.name === DEFAULT_TOPIC) && mask.context.length === 0;
  if (isUnnamedBlank) {
    return "__default__";
  }
  return mask.id || `name:${mask.name}`;
}

export function ChatItem(props: {
  onClick?: () => void;
  onDelete?: () => void;
  title: string;
  count: number;
  time: string;
  selected: boolean;
  id: string;
  index: number;
  narrow?: boolean;
  mask: Mask;
  draggable?: boolean;
}) {
  const draggableRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (props.selected && draggableRef.current) {
      draggableRef.current?.scrollIntoView({
        block: "nearest",
      });
    }
  }, [props.selected]);

  const { pathname: currentPath } = useLocation();
  const isSelected =
    props.selected && (currentPath === Path.Chat || currentPath === Path.Home);

  const renderContent = () => (
    <>
      {props.narrow ? (
        <div className={styles["chat-item-narrow"]}>
          <div className={clsx(styles["chat-item-avatar"], "no-dark")}>
            <MaskAvatar
              avatar={props.mask.avatar}
              model={props.mask.modelConfig.model}
            />
          </div>
          <div className={styles["chat-item-narrow-count"]}>{props.count}</div>
        </div>
      ) : (
        <>
          <div className={styles["chat-item-title"]}>{props.title}</div>
          <div className={styles["chat-item-info"]}>
            <div className={styles["chat-item-count"]}>
              {Locale.ChatItem.ChatItemCount(props.count)}
            </div>
            <div className={styles["chat-item-date"]}>{props.time}</div>
          </div>
        </>
      )}

      <div
        className={styles["chat-item-delete"]}
        onClickCapture={(e) => {
          props.onDelete?.();
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <DeleteIcon />
      </div>
    </>
  );

  if (props.draggable === false) {
    return (
      <div
        className={clsx(styles["chat-item"], styles["chat-group-item"], {
          [styles["chat-item-selected"]]: isSelected,
        })}
        onClick={props.onClick}
        ref={draggableRef}
        title={`${props.title}\n${Locale.ChatItem.ChatItemCount(props.count)}`}
      >
        {renderContent()}
      </div>
    );
  }

  return (
    <Draggable draggableId={`${props.id}`} index={props.index}>
      {(provided) => (
        <div
          className={clsx(styles["chat-item"], {
            [styles["chat-item-selected"]]: isSelected,
          })}
          onClick={props.onClick}
          ref={(ele) => {
            draggableRef.current = ele;
            provided.innerRef(ele);
          }}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          title={`${props.title}\n${Locale.ChatItem.ChatItemCount(
            props.count,
          )}`}
        >
          {renderContent()}
        </div>
      )}
    </Draggable>
  );
}

interface ChatGroup {
  key: string;
  name: string;
  mask: Mask;
  isDefault: boolean;
  items: { session: ChatSession; originalIndex: number }[];
}

export function ChatList(props: { narrow?: boolean }) {
  const [sessions, selectedIndex, selectSession, moveSession] = useChatStore(
    (state) => [
      state.sessions,
      state.currentSessionIndex,
      state.selectSession,
      state.moveSession,
    ],
  );
  const chatStore = useChatStore();
  const navigate = useNavigate();
  const isMobileScreen = useMobileScreen();

  const groups = useMemo<ChatGroup[]>(() => {
    const map = new Map<string, ChatGroup>();
    sessions.forEach((session, idx) => {
      const key = getMaskGroupKey(session.mask);
      const isDefault = key === "__default__";
      const existing = map.get(key);
      if (existing) {
        existing.items.push({ session, originalIndex: idx });
      } else {
        map.set(key, {
          key,
          name: isDefault ? "Chats generales" : session.mask.name,
          mask: session.mask,
          isDefault,
          items: [{ session, originalIndex: idx }],
        });
      }
    });
    return Array.from(map.values());
  }, [sessions]);

  const activeGroupKey = useMemo(() => {
    const activeSession = sessions[selectedIndex];
    return activeSession ? getMaskGroupKey(activeSession.mask) : undefined;
  }, [sessions, selectedIndex]);

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    () => (activeGroupKey ? { [activeGroupKey]: true } : {}),
  );

  useEffect(() => {
    if (activeGroupKey) {
      setExpandedGroups((prev) =>
        prev[activeGroupKey] ? prev : { ...prev, [activeGroupKey]: true },
      );
    }
  }, [activeGroupKey]);

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const onDragEnd: OnDragEndResponder = (result) => {
    const { destination, source } = result;
    if (!destination) {
      return;
    }

    if (
      destination.droppableId === source.droppableId &&
      destination.index === source.index
    ) {
      return;
    }

    moveSession(source.index, destination.index);
  };

  if (props.narrow) {
    return (
      <DragDropContext onDragEnd={onDragEnd}>
        <Droppable droppableId="chat-list">
          {(provided) => (
            <div
              className={styles["chat-list"]}
              ref={provided.innerRef}
              {...provided.droppableProps}
            >
              {sessions.map((item, i) => (
                <ChatItem
                  title={item.topic}
                  time={new Date(item.lastUpdate).toLocaleString()}
                  count={item.messages.length}
                  key={item.id}
                  id={item.id}
                  index={i}
                  selected={i === selectedIndex}
                  onClick={() => {
                    navigate(Path.Chat);
                    selectSession(i);
                  }}
                  onDelete={async () => {
                    if (
                      (!props.narrow && !isMobileScreen) ||
                      (await showConfirm(Locale.Home.DeleteChat))
                    ) {
                      chatStore.deleteSession(i);
                    }
                  }}
                  narrow={props.narrow}
                  mask={item.mask}
                />
              ))}
              {provided.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>
    );
  }

  return (
    <div className={styles["chat-list"]}>
      {groups.map((group) => {
        const isExpanded = !!expandedGroups[group.key];
        const hasActiveSession = group.key === activeGroupKey;

        return (
          <div
            key={group.key}
            className={clsx(styles["chat-group"], {
              [styles["chat-group-active"]]: hasActiveSession,
              [styles["chat-group-expanded"]]: isExpanded,
            })}
          >
            <div
              className={styles["chat-group-header"]}
              role="button"
              tabIndex={0}
              aria-expanded={isExpanded}
              onClick={() => toggleGroup(group.key)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  toggleGroup(group.key);
                }
              }}
            >
              <span
                className={clsx(styles["chat-group-chevron"], {
                  [styles["chat-group-chevron-open"]]: isExpanded,
                })}
                aria-hidden="true"
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M4.25 2.5L7.75 6L4.25 9.5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>

              <div className={clsx(styles["chat-group-avatar"], "no-dark")}>
                <MaskAvatar
                  avatar={group.mask.avatar}
                  model={group.mask.modelConfig.model}
                />
              </div>

              <span className={styles["chat-group-name"]} title={group.name}>
                {group.name}
              </span>

              <span className={styles["chat-group-count"]}>
                {group.items.length}
              </span>

              <button
                type="button"
                className={styles["chat-group-new"]}
                title={
                  group.isDefault
                    ? "Nuevo chat general"
                    : `Nuevo chat con ${group.name}`
                }
                aria-label={
                  group.isDefault
                    ? "Nuevo chat general"
                    : `Nuevo chat con ${group.name}`
                }
                onClick={(e) => {
                  e.stopPropagation();
                  chatStore.newSession(
                    group.isDefault ? undefined : group.mask,
                  );
                  setExpandedGroups((prev) => ({
                    ...prev,
                    [group.key]: true,
                  }));
                  navigate(Path.Chat);
                }}
              >
                <AddIcon />
              </button>
            </div>

            {isExpanded && (
              <div className={styles["chat-group-items"]}>
                {group.items.map(({ session, originalIndex }) => (
                  <ChatItem
                    title={session.topic}
                    time={new Date(session.lastUpdate).toLocaleString()}
                    count={session.messages.length}
                    key={session.id}
                    id={session.id}
                    index={originalIndex}
                    selected={originalIndex === selectedIndex}
                    draggable={false}
                    onClick={() => {
                      navigate(Path.Chat);
                      selectSession(originalIndex);
                    }}
                    onDelete={async () => {
                      if (
                        !isMobileScreen ||
                        (await showConfirm(Locale.Home.DeleteChat))
                      ) {
                        chatStore.deleteSession(originalIndex);
                      }
                    }}
                    mask={session.mask}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
