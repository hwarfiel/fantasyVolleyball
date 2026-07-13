"""Authentication: signup, login, password reset."""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models, ratelimit, schemas
from ..config import get_settings
from ..database import get_db
from ..deps import get_current_user
from ..security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()


@router.post("/signup", response_model=schemas.Token, status_code=status.HTTP_201_CREATED)
def signup(payload: schemas.SignupRequest, request: Request, db: Session = Depends(get_db)):
    ratelimit.enforce(request, "signup", settings.signup_rate_limit)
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
def login(request: Request, form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    ratelimit.enforce(request, "login", settings.auth_rate_limit)
    # OAuth2 form uses "username" for the identifier; we treat it as email.
    email = form.username.lower()
    user = db.scalar(select(models.User).where(func.lower(models.User.email) == email))
    if not user or not verify_password(form.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    return schemas.Token(access_token=create_access_token(user.id))


@router.post("/login-json", response_model=schemas.Token)
def login_json(payload: schemas.LoginRequest, request: Request, db: Session = Depends(get_db)):
    """JSON login convenience for the mobile client."""
    ratelimit.enforce(request, "login", settings.auth_rate_limit)
    email = payload.email.lower()
    user = db.scalar(select(models.User).where(func.lower(models.User.email) == email))
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    return schemas.Token(access_token=create_access_token(user.id))


@router.get("/me", response_model=schemas.UserOut)
def me(user: models.User = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=schemas.UserOut)
def update_me(
    payload: schemas.ProfileUpdate,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """Update the signed-in user's editable profile fields (display name)."""
    if payload.display_name is not None:
        user.display_name = payload.display_name
    db.commit()
    db.refresh(user)
    return user


@router.post("/change-password")
def change_password(
    payload: schemas.ChangePasswordRequest,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """Change the signed-in user's password after verifying the current one."""
    if not verify_password(payload.current_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    if payload.new_password == payload.current_password:
        raise HTTPException(status_code=400, detail="New password must differ from the current one")
    user.hashed_password = hash_password(payload.new_password)
    # Invalidate any outstanding reset token now that the password changed.
    user.reset_token = None
    user.reset_token_expires = None
    db.commit()
    return {"message": "Password updated"}


@router.post("/password-reset/request")
def password_reset_request(
    payload: schemas.PasswordResetRequest, request: Request, db: Session = Depends(get_db)
):
    ratelimit.enforce(request, "password-reset", settings.auth_rate_limit)
    user = db.scalar(select(models.User).where(func.lower(models.User.email) == payload.email.lower()))
    # Always return ok to avoid leaking which emails exist.
    response = {"message": "If the email exists, a reset link was sent."}
    if user:
        token = secrets.token_urlsafe(32)
        user.reset_token = token
        user.reset_token_expires = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(hours=1)
        db.commit()
        # In production the token is emailed and must never be returned in the API
        # response (that would let anyone reset any account by email alone). We only
        # surface it directly outside production to make local testing possible.
        if not settings.is_production:
            response["dev_token"] = token
    return response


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
