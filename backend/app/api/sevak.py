import json
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.rate_limit import enforce_ai_rate_limit
from app.database.session import get_db
from app.models.enterprise import FeatureFlag
from app.models.milestone3 import FamilyMember, SevakConversation, SevakMessage
from app.models.user import User
from app.schemas.milestone3 import (
    SevakChatRequest,
    SevakConversationResponse,
    SevakMessageResponse,
    SevakStructuredReply,
)
from app.services.audit_service import log_activity
from app.services.openai_service import OpenAIService

router = APIRouter(prefix="/sevak", tags=["Sevak Assistant"])


def _serialize_message(msg: SevakMessage) -> SevakMessageResponse:
    structured_obj = None
    if msg.structured_json:
        try:
            data = json.loads(msg.structured_json)
            structured_obj = SevakStructuredReply(**data)
        except Exception:
            structured_obj = None
    return SevakMessageResponse(
        id=msg.id,
        conversation_id=msg.conversation_id,
        sender=msg.sender,
        content=msg.content,
        structured=structured_obj,
        urgent_flag=msg.urgent_flag,
        ai_engine=msg.ai_engine,
        created_at=msg.created_at,
    )


@router.get("/conversations", response_model=List[SevakConversationResponse])
def list_conversations(
    family_member_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(SevakConversation).filter(SevakConversation.user_id == current_user.id)
    if family_member_id is not None:
        query = query.filter(SevakConversation.family_member_id == family_member_id)
    return query.order_by(SevakConversation.updated_at.desc(), SevakConversation.id.desc()).all()


@router.get("/conversations/{conversation_id}/messages", response_model=List[SevakMessageResponse])
def list_conversation_messages(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conv = db.query(SevakConversation).filter(SevakConversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    if conv.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view this chat.")

    msgs = (
        db.query(SevakMessage)
        .filter(SevakMessage.conversation_id == conversation_id)
        .order_by(SevakMessage.id.asc())
        .all()
    )
    return [_serialize_message(m) for m in msgs]


@router.delete("/conversations/{conversation_id}", status_code=status.HTTP_200_OK)
def delete_conversation(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conv = db.query(SevakConversation).filter(SevakConversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    if conv.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete this chat.")

    db.delete(conv)
    db.commit()
    return {"message": "Conversation cleared.", "id": conversation_id}


@router.post("/chat")
def chat_with_sevak(
    payload: SevakChatRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(enforce_ai_rate_limit),
):
    """Send a question to Sevak, persist conversation history, and return safety-checked structured guidance."""
    if payload.family_member_id is not None:
        member = (
            db.query(FamilyMember)
            .filter(
                FamilyMember.id == payload.family_member_id,
                FamilyMember.account_user_id == current_user.id,
                FamilyMember.is_active.is_(True),
            )
            .first()
        )
        if not member:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected family profile was not found on your account.",
            )

    conv: Optional[SevakConversation] = None
    if payload.conversation_id is not None:
        conv = db.query(SevakConversation).filter(SevakConversation.id == payload.conversation_id).first()
        if not conv:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
        if conv.user_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this conversation.")
        conv.language = payload.language
    else:
        title_snippet = payload.message.strip()[:60]
        conv = SevakConversation(
            user_id=current_user.id,
            family_member_id=payload.family_member_id,
            language=payload.language,
            title=title_snippet or "Sevak Health Chat",
        )
        db.add(conv)
        db.commit()
        db.refresh(conv)

    recent_rows = (
        db.query(SevakMessage)
        .filter(SevakMessage.conversation_id == conv.id)
        .order_by(SevakMessage.id.desc())
        .limit(8)
        .all()
    )
    history: List[Dict[str, str]] = [
        {"role": "assistant" if row.sender == "sevak" else "user", "content": row.content}
        for row in reversed(recent_rows)
    ]

    user_msg = SevakMessage(
        conversation_id=conv.id,
        sender="user",
        content=payload.message.strip(),
        urgent_flag=False,
        ai_engine="User Input",
    )
    db.add(user_msg)
    db.commit()
    db.refresh(user_msg)

    sevak_flag = db.query(FeatureFlag).filter(FeatureFlag.key == "live_ai_sevak").first()
    if sevak_flag and not sevak_flag.enabled:
        reply_dict = {
            "summary": "Live AI Sevak is currently turned off by platform administrators. Please browse Symptom Explorer or verified clinic resources.",
            "what_to_do": ["Use Symptom Explorer or Health Information for verified health guidance."],
            "urgent_signs": ["Call 108 or visit your nearest PHC immediately for chest pain, trouble breathing, or severe bleeding."],
            "next_step": "Check back later or contact an ASHA worker / clinic doctor.",
            "safety_note": "Informational guidance only; does not replace a doctor.",
            "urgent_flag": False,
            "ai_engine": "Feature Flag Disabled",
        }
    else:
        reply_dict = OpenAIService.sevak_assist(
            message=payload.message.strip(),
            language=payload.language,
            history=history,
        )

    assistant_msg = SevakMessage(
        conversation_id=conv.id,
        sender="sevak",
        content=reply_dict.get("summary", ""),
        structured_json=json.dumps(reply_dict, ensure_ascii=False),
        urgent_flag=bool(reply_dict.get("urgent_flag", False)),
        ai_engine=reply_dict.get("ai_engine", "AarogyaSeva Sevak Engine"),
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    log_activity(
        db,
        user_id=current_user.id,
        action="SEVAK_CHAT",
        resource_type="sevak_conversation",
        resource_id=conv.id,
        details=f"Sevak chat in {payload.language}; urgent={assistant_msg.urgent_flag}",
        ip_address=request.client.host if request.client else None,
    )

    return {
        "conversation": SevakConversationResponse(
            id=conv.id,
            user_id=conv.user_id,
            family_member_id=conv.family_member_id,
            language=conv.language,
            title=conv.title,
            created_at=conv.created_at,
            updated_at=conv.updated_at,
        ),
        "user_message": _serialize_message(user_msg),
        "sevak_message": _serialize_message(assistant_msg),
    }
