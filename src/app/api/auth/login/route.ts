import { NextRequest, NextResponse } from 'next/server';
import { signJWT } from '@/lib/auth/jwt';
import {
  getUserTokenVersion,
  resolveUserRole,
  TOKEN_VERSION_CLAIM,
} from '@/lib/auth/session';
import { checkRateLimit, getClientIp } from '@/lib/auth/rate-limit';
import bcrypt from 'bcryptjs';
import { UserService } from '@/lib/supabase';

// 회원 여부가 드러나지 않도록 실패 메시지는 하나로 통일
const LOGIN_FAILED_MESSAGE = '이메일 또는 비밀번호가 올바르지 않습니다.';

// 없는 사용자도 bcrypt 비교를 한 번 하도록 하는 더미 해시 (응답 시간 차이 완화)
const DUMMY_PASSWORD_HASH =
  '$2b$12$VYoNLIDlsLK2ji55z2/fIe3BhpKt90IMKZaNtw7EZSSiJR0s5w36W';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password } = body;

    // 입력 검증
    if (!email || !password) {
      return NextResponse.json(
        { error: '이메일과 비밀번호를 입력해주세요.' },
        { status: 400 }
      );
    }

    if (typeof email !== 'string' || typeof password !== 'string') {
      return NextResponse.json(
        { error: LOGIN_FAILED_MESSAGE },
        { status: 401 }
      );
    }

    // 요청 횟수 제한 (IP·이메일 기준)
    const rateLimit = await checkRateLimit({
      action: 'login',
      keys: [`ip:${getClientIp(request)}`, `email:${email.trim().toLowerCase()}`],
      limit: 10,
      windowSeconds: 15 * 60,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.' },
        { status: 429 }
      );
    }

    // Supabase에서 사용자 조회
    const user = await UserService.findByEmail(email);

    // 비밀번호 검증 (사용자가 없어도 더미 해시와 비교해 응답 시간을 맞춤)
    const isPasswordValid = await bcrypt.compare(
      password,
      user?.password || DUMMY_PASSWORD_HASH
    );
    if (!user || !user.password || !isPasswordValid) {
      return NextResponse.json(
        { error: LOGIN_FAILED_MESSAGE },
        { status: 401 }
      );
    }

    // 계정 인증 상태 확인 (비밀번호가 맞을 때만 안내)
    if (user.role === 'unauthorized') {
      return NextResponse.json(
        { 
          error: '이메일 인증이 완료되지 않은 계정입니다. 이메일을 확인하여 인증을 완료해 주세요.',
          code: 'EMAIL_NOT_VERIFIED'
        },
        { status: 403 }
      );
    }

    // DB role이 우선, ADMIN_EMAILS는 보조
    const finalRole = resolveUserRole(user) === 'admin' ? 'admin' : 'user';

    // 로그아웃·비밀번호 변경 시 옛 토큰을 거부하기 위한 세션 버전
    const tokenVersion = await getUserTokenVersion(user.id);

    // JWT 토큰 생성
    const token = await signJWT({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: finalRole,
      [TOKEN_VERSION_CLAIM]: tokenVersion,
    });

    // 응답 생성
    const response = NextResponse.json({
      message: '로그인 성공',
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: finalRole,
        isAdmin: finalRole === 'admin'
      }
    });

    // HTTP-Only 쿠키로 토큰 설정
    response.cookies.set('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7, // 7일
      path: '/'
    });

    return response;

  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json(
      { error: '로그인 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}