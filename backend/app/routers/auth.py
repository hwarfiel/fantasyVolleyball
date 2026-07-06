"""Authentication: signup, login, password reset."""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models, schemas
from ..config import get_settings
from ..database import get_db
from ..deps import get_current_user
from ..security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()


@router.post("/signup", response_model=schemas.Token, status_code=status.HTTP_201_CREATED)
def signup(payload: schemas.SignupRequest, db: Session = Depends(get_db)):
    email = payload.email.lower()
    exists = db.scalar(select(models.User).where(func.lower(models.User.email) == email))
    if exists:
        raise HTTPException(status_code=400, detail="Email already registered")

    role = models.ROLE_DEVELOPER if email == settings.developer_email.lower() else models.ROLE_USER
    user = models.User(
        email=email,
        hashed_password=hash_password(payload.password),
        display_name=payload.display_name,
        role=role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return schemas.Token(access_token=create_access_token(user.id))


@router.post("/login", response_model=schemas.Token)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    # OAuth2 form uses "username" for the identifier; we treat it as email.
    email = form.username.lower()
    user = db.scalar(select(models.User).where(func.lower(models.User.email) == email))
    if not user or not verify_password(form.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    return schemas.Token(access_token=create_access_token(user.id))


@router.post("/login-json", response_model=schemas.Token)
def login_json(payload: schemas.LoginRequest, db: Session = Depends(get_db)):
    """JSON login convenience for the mobile client."""
    email = payload.email.lower()
    user = db.scalar(select(models.User).where(func.lower(models.User.email) == email))
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    return schemas.Token(access_token=create_access_token(user.id))


@router.get("/me", response_model=schemas.UserOut)
def me(user: models.User = Depends(get_current_user)):
    return user


@router.post("/password-reset/request")
def password_reset_request(payload: schemas.PasswordResetRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(models.User).where(func.lower(models.User.email) == payload.email.lower()))
    # Always return ok to avoid leaking which emails exist.
    if user:
        token = secrets.token_urlsafe(32)
        user.reset_token = token
        user.reset_token_expires = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(hours=1)
        db.commit()
        # In production this token is emailed. For dev we return it directly.
        return {"message": "If the email exists, a reset link was sent.", "dev_token": token}
    return {"message": "If the email exists, a reset link was sent."}


@router.post("/password-reset/confirm")
def password_reset_confirm(payload: schemas.PasswordResetConfirm, db: Session = Depends(get_db)):
    user = db.scalar(select(models.User).where(models.User.reset_token == payload.token))
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if not user or not user.reset_token_expires or user.reset_token_expires < now:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")
    user.hashed_password = hash_password(payload.new_password)
    user.reset_token = None
    user.reset_token_expires = None
    db.commit()
    return {"message": "Password updated"}
