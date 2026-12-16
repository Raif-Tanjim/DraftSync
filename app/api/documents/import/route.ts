import { NextResponse } from 'next/server';
import { getActiveUser } from '@/lib/auth';
import {
  deriveTitleFromFilename,
  extractImportedFile,
  ImportValidationError,
  validateImportFile,
} from '@/lib/file-import';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
  try {
    const activeUser = await getActiveUser();
    const formData = await request.formData().catch(() => null);

    if (!formData) {
      return NextResponse.json(
        { error: 'Expected multipart/form-data with a file field.' },
        { status: 400 }
      );
    }

    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          error:
            'No file provided. Supports .txt, .md, .docx, .pdf & images with text (OCR) up to 5 MB.',
        },
        { status: 400 }
      );
    }

    const buffer = await file.arrayBuffer();
    const validation = validateImportFile(file.name, buffer.byteLength);

    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const { html, icon } = await extractImportedFile(file.name, buffer);

    // Optional extract-only mode for inserting files into an existing document at cursor
    const url = new URL(request.url);
    if (url.searchParams.get('mode') === 'extract' || formData.get('mode') === 'extract') {
      return NextResponse.json({ html, icon }, { status: 200 });
    }

    const title = deriveTitleFromFilename(file.name);

    const document = await prisma.document.create({
      data: {
        title,
        content: html,
        icon,
        ownerId: activeUser.id,
        lastEditedById: activeUser.id,
        versions: {
          create: {
            title,
            content: html,
            savedById: activeUser.id,
          },
        },
      },
      include: {
        owner: true,
        lastEditedBy: true,
      },
    });

    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    if (error instanceof ImportValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error('POST /api/documents/import error:', error);
    return NextResponse.json({ error: 'Failed to import document' }, { status: 500 });
  }
}
