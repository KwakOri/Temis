import { NextRequest, NextResponse } from 'next/server';
import {
  getUploadValidationOptions,
  isUploadType,
  matchesMagicBytes,
  uploadMultipleFiles,
  validateFiles,
} from '@/lib/file-utils';
import { extractTokenFromRequest, extractTokenFromCookie } from '@/lib/auth/jwt';
import { verifySessionToken } from '@/lib/auth/session';
import { isUuid } from '@/lib/postgrest-filter';
import { supabaseAdminServer } from '@/lib/supabase-admin-server';

export async function POST(request: NextRequest) {
  try {
    // JWT 토큰에서 사용자 인증 확인
    let token = extractTokenFromRequest(request);
    if (!token) {
      token = extractTokenFromCookie(request.headers.get('cookie'));
    }
    
    if (!token) {
      return NextResponse.json(
        { error: '인증이 필요합니다.' },
        { status: 401 }
      );
    }

    // 세션 검증 (DB 사용자 존재·token_version·현재 role)
    const payload = await verifySessionToken(token);
    if (!payload) {
      return NextResponse.json(
        { error: '유효하지 않은 토큰입니다.' },
        { status: 401 }
      );
    }

    // FormData에서 파일들 추출
    const formData = await request.formData();
    const files: File[] = [];
    
    formData.forEach((value, key) => {
      if (value instanceof File) {
        files.push(value);
      }
    });

    if (files.length === 0) {
      return NextResponse.json(
        { error: '업로드할 파일이 없습니다.' },
        { status: 400 }
      );
    }

    // 업로드 유형은 필수. 빼거나 모르는 값이면 형식 제한이 꺼지지 않도록 거부한다.
    const rawUploadType = formData.get('type');
    if (typeof rawUploadType !== 'string' || !isUploadType(rawUploadType)) {
      return NextResponse.json(
        { error: '업로드 유형이 올바르지 않습니다.' },
        { status: 400 }
      );
    }
    const uploadType = rawUploadType;
    const validationOptions = getUploadValidationOptions(uploadType);

    // 파일 검증
    const validation = validateFiles(files, validationOptions);
    if (!validation.isValid) {
      return NextResponse.json(
        { error: validation.error },
        { status: 400 }
      );
    }

    // 선언한 형식과 실제 내용(매직 바이트)이 맞는지 확인
    for (const file of files) {
      const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      if (!matchesMagicBytes(head, file.type)) {
        return NextResponse.json(
          { error: '파일 내용이 형식과 일치하지 않습니다.' },
          { status: 400 }
        );
      }
    }

    // order_id와 file_category 추출
    const rawOrderId = formData.get('order_id');
    const orderId =
      typeof rawOrderId === 'string' && rawOrderId.trim() ? rawOrderId.trim() : undefined;
    const rawFileCategory = formData.get('file_category');
    const fileCategory =
      rawFileCategory === 'character_image' || rawFileCategory === 'reference'
        ? rawFileCategory
        : undefined;

    // 주문에 바로 붙이는 경우: 본인 주문인지 확인 (관리자는 예외)
    if (orderId) {
      if (!isUuid(orderId)) {
        return NextResponse.json(
          { error: '주문 정보가 올바르지 않습니다.' },
          { status: 400 }
        );
      }
      if (payload.role !== 'admin') {
        const { data: order, error: orderError } = await supabaseAdminServer
          .from('custom_timetable_orders')
          .select('id')
          .eq('id', orderId)
          .eq('user_id', Number(payload.userId))
          .maybeSingle();
        if (orderError) {
          throw orderError;
        }
        if (!order) {
          return NextResponse.json(
            { error: '주문을 찾을 수 없습니다.' },
            { status: 404 }
          );
        }
      }
    }

    // 파일 업로드 (userId, orderId, fileCategory 전달)
    const uploadedFiles = await uploadMultipleFiles(
      files,
      Number(payload.userId),
      `uploads/custom-orders/${uploadType}`,
      orderId,
      fileCategory
    );

    return NextResponse.json({
      success: true,
      files: uploadedFiles,
    });

  } catch (error) {
    console.error('업로드 API 에러:', error);
    return NextResponse.json(
      { error: '파일 업로드에 실패했습니다.' },
      { status: 500 }
    );
  }
}

// 파일 삭제 API
export async function DELETE(request: NextRequest) {
  try {
    // JWT 토큰에서 사용자 인증 확인
    let token = extractTokenFromRequest(request);
    if (!token) {
      token = extractTokenFromCookie(request.headers.get('cookie'));
    }
    
    if (!token) {
      return NextResponse.json(
        { error: '인증이 필요합니다.' },
        { status: 401 }
      );
    }

    // 세션 검증 (DB 사용자 존재·token_version·현재 role)
    const payload = await verifySessionToken(token);
    if (!payload) {
      return NextResponse.json(
        { error: '유효하지 않은 토큰입니다.' },
        { status: 401 }
      );
    }

    const { fileIds } = await request.json();

    if (
      !fileIds ||
      !Array.isArray(fileIds) ||
      fileIds.length === 0 ||
      fileIds.length > 50 ||
      !fileIds.every((fileId) => isUuid(fileId))
    ) {
      return NextResponse.json(
        { error: '삭제할 파일 ID가 필요합니다.' },
        { status: 400 }
      );
    }

    // 본인이 올린 파일만 삭제 가능 (관리자는 예외)
    if (payload.role !== 'admin') {
      const uniqueFileIds = Array.from(new Set(fileIds as string[]));
      const { data: ownedFiles, error: ownedFilesError } = await supabaseAdminServer
        .from('files')
        .select('id')
        .in('id', uniqueFileIds)
        .eq('created_by', Number(payload.userId));

      if (ownedFilesError) {
        throw ownedFilesError;
      }

      if ((ownedFiles ?? []).length !== uniqueFileIds.length) {
        return NextResponse.json(
          { error: '삭제할 수 없는 파일이 포함되어 있습니다.' },
          { status: 403 }
        );
      }
    }

    // 파일 삭제 (소프트 삭제)
    const { deleteMultipleFiles } = await import('@/lib/file-utils');
    await deleteMultipleFiles(fileIds);

    return NextResponse.json({
      success: true,
      message: '파일이 삭제되었습니다.',
    });

  } catch (error) {
    console.error('파일 삭제 API 에러:', error);
    return NextResponse.json(
      { error: '파일 삭제에 실패했습니다.' },
      { status: 500 }
    );
  }
}
