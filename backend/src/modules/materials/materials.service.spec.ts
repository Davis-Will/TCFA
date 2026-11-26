import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { MaterialsService } from './materials.service';
import { PrismaService } from '../../prisma/prisma.service';
import { MaterialType, RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

describe('MaterialsService', () => {
  let service: MaterialsService;
  let prisma: {
    learningMaterial: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
      count: jest.Mock;
    };
    learningMaterialVersion: {
      create: jest.Mock;
    };
    learningMaterialAccess: {
      create: jest.Mock;
    };
    student: {
      findUnique: jest.Mock;
    };
    class: {
      findUnique: jest.Mock;
    };
    subject: {
      findUnique: jest.Mock;
    };
    academicSession: {
      findUnique: jest.Mock;
    };
    term: {
      findUnique: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const teacher: AuthenticatedUser = {
    id: 'teacher-1',
    email: 'teacher@haven.edu',
    firstName: 'Toni',
    lastName: 'Teacher',
    roleCode: RoleCode.TEACHER,
    schoolId: 'school-1',
    permissions: [],
    isActive: true,
  };

  const student: AuthenticatedUser = {
    id: 'student-1',
    email: 'student@haven.edu',
    firstName: 'Jane',
    lastName: 'Student',
    roleCode: RoleCode.STUDENT,
    schoolId: 'school-1',
    permissions: [],
    isActive: true,
  };

  const mockMaterial = {
    id: 'mat-1',
    schoolId: 'school-1',
    sessionId: 'sess-1',
    termId: 'term-1',
    classId: 'class-1',
    armId: null,
    subjectId: 'sub-1',
    title: 'Intro to Photosynthesis Notes',
    description: 'Comprehensive chapter guide',
    materialType: MaterialType.DOCUMENT,
    currentVersion: 1,
    isPublished: true,
    createdById: 'teacher-1',
    class: { id: 'class-1', name: 'SS 2' },
    subject: { id: 'sub-1', name: 'Biology' },
    session: { id: 'sess-1', name: '2026/2027' },
    term: { id: 'term-1', name: 'First Term' },
    createdBy: { id: 'teacher-1', firstName: 'Toni', lastName: 'Teacher' },
    versions: [
      {
        id: 'ver-1',
        materialId: 'mat-1',
        versionNumber: 1,
        fileName: 'photosynthesis.pdf',
        originalName: 'photosynthesis.pdf',
        mimeType: 'application/pdf',
        fileSize: 1048576,
        storagePath: '/uploads/photosynthesis.pdf',
      },
    ],
  };

  beforeEach(async () => {
    prisma = {
      learningMaterial: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        count: jest.fn(),
      },
      learningMaterialVersion: {
        create: jest.fn(),
      },
      learningMaterialAccess: {
        create: jest.fn(),
      },
      student: {
        findUnique: jest.fn(),
      },
      class: {
        findUnique: jest.fn(),
      },
      subject: {
        findUnique: jest.fn(),
      },
      academicSession: {
        findUnique: jest.fn(),
      },
      term: {
        findUnique: jest.fn(),
      },
      $transaction: jest.fn((cb) => cb(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MaterialsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<MaterialsService>(MaterialsService);
  });

  describe('createMaterial', () => {
    it('should create material and initial version when valid', async () => {
      prisma.class.findUnique.mockResolvedValue({
        id: 'class-1',
        schoolId: 'school-1',
      });
      prisma.subject.findUnique.mockResolvedValue({
        id: 'sub-1',
        schoolId: 'school-1',
      });
      prisma.academicSession.findUnique.mockResolvedValue({
        id: 'sess-1',
        schoolId: 'school-1',
      });
      prisma.term.findUnique.mockResolvedValue({
        id: 'term-1',
        sessionId: 'sess-1',
      });

      prisma.learningMaterial.create.mockResolvedValue(mockMaterial);
      prisma.learningMaterialVersion.create.mockResolvedValue(
        mockMaterial.versions[0],
      );

      const result = await service.createMaterial(
        {
          title: 'Intro to Photosynthesis Notes',
          description: 'Comprehensive chapter guide',
          materialType: MaterialType.DOCUMENT,
          sessionId: 'sess-1',
          termId: 'term-1',
          classId: 'class-1',
          subjectId: 'sub-1',
          fileName: 'photosynthesis.pdf',
          originalName: 'photosynthesis.pdf',
          mimeType: 'application/pdf',
          fileSize: 1048576,
          storagePath: '/uploads/photosynthesis.pdf',
        },
        teacher,
      );

      expect(result.id).toBe('mat-1');
      expect(prisma.learningMaterial.create).toHaveBeenCalled();
    });
  });

  describe('listMaterials', () => {
    it('should scope list to student class and published items', async () => {
      prisma.student.findUnique.mockResolvedValue({
        id: 'st-1',
        userId: 'student-1',
        schoolId: 'school-1',
        classId: 'class-1',
        armId: null,
      });
      prisma.learningMaterial.findMany.mockResolvedValue([mockMaterial]);
      prisma.learningMaterial.count.mockResolvedValue(1);

      const result = await service.listMaterials({}, student);
      expect(result.items).toHaveLength(1);
      expect(prisma.learningMaterial.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            schoolId: 'school-1',
            classId: 'class-1',
            isPublished: true,
          }),
        }),
      );
    });
  });

  describe('getMaterial', () => {
    it('should block student from another class', async () => {
      prisma.learningMaterial.findUnique.mockResolvedValue(mockMaterial);
      prisma.student.findUnique.mockResolvedValue({
        id: 'st-2',
        userId: 'student-1',
        schoolId: 'school-1',
        classId: 'class-999',
        armId: null,
      });

      await expect(service.getMaterial('mat-1', student)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
