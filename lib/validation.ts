import { z } from 'zod';

export const switchUserSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60, 'Name must be 60 characters or less'),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  switchTo: z.boolean().optional(),
});

export const createDocumentSchema = z.object({
  title: z.string().trim().min(1, 'Title cannot be empty').max(200).optional(),
  content: z.string().optional(),
  icon: z.string().trim().min(1).max(16).optional(),
  template: z.enum(['blank', 'meeting-notes', 'project-spec']).optional(),
});

export const updateDocumentSchema = z.object({
  title: z.string().trim().min(1, 'Title cannot be empty').max(200).optional(),
  content: z.string().optional(),
  icon: z.string().trim().min(1).max(16).optional(),
  starred: z.boolean().optional(),
  restoreFromTrash: z.boolean().optional(),
  expectedUpdatedAt: z.string().optional(),
  forceOverwrite: z.boolean().optional(),
  createVersion: z.boolean().optional(),
});

export const shareDocumentSchema = z
  .object({
    userId: z.string().min(1).optional(),
    email: z.string().trim().toLowerCase().email('Valid email is required').optional(),
    name: z.string().trim().min(1).max(60).optional(),
    role: z.enum(['EDITOR', 'VIEWER']),
    note: z.string().max(500).optional().nullable(),
  })
  .refine((data) => Boolean(data.userId || data.email), {
    message: 'Select a user or enter an email address',
  });

export const deleteShareSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
});

export const createCommentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
  selectedText: z.string().trim().max(1000).optional().nullable(),
});

export const updateCommentSchema = z.object({
  resolved: z.boolean(),
});

export const aiAssistSchema = z.object({
  text: z.string().min(1, 'Text is required').max(20000),
  mode: z.enum(['grammar', 'concise', 'checklist']),
});
