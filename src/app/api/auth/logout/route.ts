import { NextRequest, NextResponse } from 'next/server';
import { extractTokenFromCookie, extractTokenFromRequest } from '@/lib/auth/jwt';
import { revokeUserSessions, verifySessionToken } from '@/lib/auth/session';

export async function POST(request: NextRequest) {
  try {
    // 유효한 세션이면 token_version을 올려 이 사용자의 기존 토큰을 모두 무효화
    const token =
      extractTokenFromRequest(request) ||
      extractTokenFromCookie(request.headers.get('cookie'));
    if (token) {
      try {
        const payload = await verifySessionToken(token);
        if (payload) {
          await revokeUserSessions(payload.userId);
        }
      } catch (revokeError) {
        // 무효화에 실패해도 쿠키 삭제(로그아웃)는 진행
        console.error('Logout session revoke error:', revokeError);
      }
    }

    const response = NextResponse.json({
      message: '로그아웃 되었습니다.'
    });

    // 인증 토큰 쿠키 제거 (token과 auth-token 모두 제거)
    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax' as const,
      maxAge: 0, // 즉시 만료
      expires: new Date(0), // 과거 날짜로 설정하여 확실히 제거
      path: '/'
    };

    response.cookies.set('token', '', cookieOptions);
    response.cookies.set('auth-token', '', cookieOptions);

    return response;

  } catch (error) {
    console.error('Logout error:', error);
    return NextResponse.json(
      { error: '로그아웃 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}