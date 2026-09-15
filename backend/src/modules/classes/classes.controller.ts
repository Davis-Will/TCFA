import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ClassesService } from './classes.service';
import {
  CreateArmDto,
  CreateClassDto,
  QueryClassesDto,
  UpdateArmDto,
  UpdateClassDto,
} from './dto/class.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { Audit } from '../audit/audit.decorator';
import { RoleCode } from '../../generated/prisma/enums';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

@Controller('classes')
export class ClassesController {
  constructor(private readonly classesService: ClassesService) {}

  @Get()
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  list(
    @Query() query: QueryClassesDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.classesService.list(query, actor);
  }

  @Post()
  @Audit('CLASS_CREATE', 'Class')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  create(@Body() dto: CreateClassDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.classesService.create(dto, actor);
  }

  @Get(':id')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  findOne(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.classesService.findOne(id, actor);
  }

  @Patch(':id')
  @Audit('CLASS_UPDATE', 'Class', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateClassDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.classesService.update(id, dto, actor);
  }

  @Delete(':id')
  @Audit('CLASS_DELETE', 'Class', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  remove(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.classesService.remove(id, actor);
  }

  @Get(':id/arms')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.SCHOOL_ADMIN,
    RoleCode.TEACHER,
    RoleCode.STUDENT,
  )
  listArms(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.classesService.listArms(id, actor);
  }

  @Post(':id/arms')
  @Audit('CLASS_ARM_CREATE', 'ClassArm')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  createArm(
    @Param('id') id: string,
    @Body() dto: CreateArmDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.classesService.createArm(id, dto, actor);
  }

  @Patch('arms/:id')
  @Audit('CLASS_ARM_UPDATE', 'ClassArm', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  updateArm(
    @Param('id') id: string,
    @Body() dto: UpdateArmDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.classesService.updateArm(id, dto, actor);
  }

  @Delete('arms/:id')
  @Audit('CLASS_ARM_DELETE', 'ClassArm', 'id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.SCHOOL_ADMIN)
  removeArm(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.classesService.removeArm(id, actor);
  }
}
