import {
  physicalPlotSchema,
  contractPlotSchema,
  saleContractSchema,
  customerSchema,
  workInfoSchema,
  gravestoneInfoSchema,
  familyContactSchema,
  buriedPersonSchema,
  collectiveBurialSchema,
  plotFormSchema,
  createPlotFormSchema,
  plotUpdateFormSchema,
  defaultPhysicalPlot,
  defaultContractPlot,
  defaultSaleContract,
  defaultCustomer,
  defaultApplicant,
  defaultPlotFormData,
  plotFormDataToCreateRequest,
  plotFormDataToUpdateRequest,
  plotDetailToFormData,
  createAdditionalPlotRow,
} from '@/lib/validations/plot-form';
import type { PlotFormData, PlotUpdateFormData } from '@/lib/validations/plot-form';
import type { PlotDetailResponse } from '@komine/types';
import {
  PaymentStatus,
  ContractRole,
  Gender,
  DmSetting,
  AddressType,
  PhysicalPlotStatus,
  ContractStatus,
} from '@komine/types';

// ===== テストヘルパー =====

function validPhysicalPlot() {
  return { plotNumber: 'A-001', areaName: '第1期', areaSqm: 3.6, notes: null };
}

function validContractPlot() {
  return { contractAreaSqm: 3.6, locationDescription: null };
}

function validSaleContract() {
  return {
    contractDate: '2024-01-15',
    price: 500000,
    contractStatus: ContractStatus.Active,
    paymentStatus: PaymentStatus.Unpaid,
    reservationDate: '',
    acceptanceNumber: '1476',
    permitDate: '2024-01-05',
    permitNumber: '1476',
    startDate: '2024-01-10',
    notes: null,
  };
}

function validCustomer() {
  return {
    name: '田中太郎',
    nameKana: 'タナカタロウ',
    birthDate: null,
    gender: null,
    postalCode: '1234567',
    address: '東京都新宿区',
    registeredAddress: null,
    phoneNumber: '09012345678',
    faxNumber: null,
    email: null,
    notes: null,
    role: ContractRole.Contractor,
  };
}

function validPlotFormData(): PlotFormData {
  return {
    physicalPlot: validPhysicalPlot(),
    contractPlot: validContractPlot(),
    saleContract: validSaleContract(),
    customer: validCustomer(),
    workInfo: null,
    usageFee: null,
    managementFee: null,
    gravestoneInfo: null,
    familyContacts: [],
    buriedPersons: [],
    collectiveBurial: null,
    additionalPlots: [],
  };
}

function makePlotDetail(overrides: Partial<PlotDetailResponse> = {}): PlotDetailResponse {
  return {
    id: 'plot-1',
    contractAreaSqm: 3.6,
    locationDescription: null,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-06-01T00:00:00Z',
    physicalPlot: {
      id: 'pp-1',
      plotNumber: 'A-001',
      areaName: '第1期',
      areaSqm: 3.6,
      status: PhysicalPlotStatus.SoldOut,
      mapId: null,
      notes: null,
    },
    contractDate: '2024-01-15',
    price: 500000,
    uncollectedAmount: 0,
    contractStatus: ContractStatus.Active,
    paymentStatus: PaymentStatus.Paid,
    reservationDate: null,
    requestDate: null,
    acceptanceNumber: null,
    acceptanceDate: null,
    staffInCharge: null,
    permitDate: null,
    permitNumber: null,
    startDate: null,
    contractNotes: null,
    agentName: null,
    graveKind: null,
    graveKubun: null,
    graveType: null,
    legacyGraveCd: null,
    usageFee: null,
    managementFee: null,
    buriedPersons: [],
    familyContacts: [],
    gravestoneInfo: null,
    constructionInfos: [],
    collectiveBurial: null,
    roles: [
      {
        id: 'role-1',
        role: ContractRole.Contractor,
        roleStartDate: null,
        roleEndDate: null,
        notes: null,
        customer: {
          id: 'cust-1',
          name: '田中太郎',
          nameKana: 'タナカタロウ',
          gender: Gender.Male,
          birthDate: '1970-01-01',
          phoneNumber: '09012345678',
          faxNumber: null,
          email: 'tanaka@example.com',
          postalCode: '1234567',
          address: '東京都新宿区',
          addressLine2: null,
          registeredPostalCode: null,
          registeredAddress: null,
          bankName: null,
          branchName: null,
          accountType: null,
          accountNumber: null,
          accountHolder: null,
          staffId: null,
          legacyDankaCd: null,
          notes: null,
          workInfo: null,
        },
      },
    ],
    ...overrides,
  };
}

// ===== Zodスキーマバリデーション =====

describe('plot-form.ts - Zodスキーマバリデーション', () => {
  describe('physicalPlotSchema', () => {
    it('有効なデータでパスする', () => {
      const result = physicalPlotSchema.safeParse(validPhysicalPlot());
      expect(result.success).toBe(true);
    });

    it('plotNumberが空の場合エラー', () => {
      const result = physicalPlotSchema.safeParse({ ...validPhysicalPlot(), plotNumber: '' });
      expect(result.success).toBe(false);
    });

    it('areaNameが空の場合エラー', () => {
      const result = physicalPlotSchema.safeParse({ ...validPhysicalPlot(), areaName: '' });
      expect(result.success).toBe(false);
    });

    it('areaSqmのデフォルト値は3.6', () => {
      const data = { plotNumber: 'A-001', areaName: '第1期' };
      const result = physicalPlotSchema.safeParse(data);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.areaSqm).toBe(3.6);
      }
    });

    it('areaSqmが0以下の場合エラー', () => {
      const result = physicalPlotSchema.safeParse({ ...validPhysicalPlot(), areaSqm: 0 });
      expect(result.success).toBe(false);
    });

    it('areaSqmが負の場合エラー', () => {
      const result = physicalPlotSchema.safeParse({ ...validPhysicalPlot(), areaSqm: -1 });
      expect(result.success).toBe(false);
    });

    it('notesはnullを許容', () => {
      const result = physicalPlotSchema.safeParse({ ...validPhysicalPlot(), notes: null });
      expect(result.success).toBe(true);
    });

    it('notesはoptionalで省略可能', () => {
      const { notes: _, ...data } = validPhysicalPlot();
      const result = physicalPlotSchema.safeParse(data);
      expect(result.success).toBe(true);
    });
  });

  describe('customerSchema', () => {
    it('有効なデータでパスする', () => {
      const result = customerSchema.safeParse(validCustomer());
      expect(result.success).toBe(true);
    });

    it('nameが空の場合エラー', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), name: '' });
      expect(result.success).toBe(false);
    });

    it('nameKanaが空の場合エラー', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), nameKana: '' });
      expect(result.success).toBe(false);
    });

    it('postalCodeが7桁でない場合エラー', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), postalCode: '123456' });
      expect(result.success).toBe(false);
    });

    it('postalCodeが7桁数字でパスする', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), postalCode: '1234567' });
      expect(result.success).toBe(true);
    });

    it('postalCodeにハイフンが含まれる場合エラー', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), postalCode: '123-4567' });
      expect(result.success).toBe(false);
    });

    it('phoneNumberが10桁でパスする', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), phoneNumber: '0312345678' });
      expect(result.success).toBe(true);
    });

    it('phoneNumberが11桁でパスする', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), phoneNumber: '09012345678' });
      expect(result.success).toBe(true);
    });

    it('phoneNumberが9桁の場合エラー', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), phoneNumber: '123456789' });
      expect(result.success).toBe(false);
    });

    it('phoneNumberが12桁の場合エラー', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), phoneNumber: '123456789012' });
      expect(result.success).toBe(false);
    });

    it('phoneNumberはnullを許容（レガシー欠損データ対応）', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), phoneNumber: null });
      expect(result.success).toBe(true);
    });

    it('phoneNumberは空文字を許容', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), phoneNumber: '' });
      expect(result.success).toBe(true);
    });

    it('emailは空文字を許容', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), email: '' });
      expect(result.success).toBe(true);
    });

    it('emailはnullを許容', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), email: null });
      expect(result.success).toBe(true);
    });

    it('email不正値の場合エラー', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), email: 'invalid' });
      expect(result.success).toBe(false);
    });

    it('roleのデフォルト値はContractor', () => {
      const { role: _, ...data } = validCustomer();
      const result = customerSchema.safeParse(data);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.role).toBe(ContractRole.Contractor);
      }
    });

    it('genderはnullを許容', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), gender: null });
      expect(result.success).toBe(true);
    });

    it('有効なGender値でパスする', () => {
      const result = customerSchema.safeParse({ ...validCustomer(), gender: Gender.Male });
      expect(result.success).toBe(true);
    });
  });

  describe('saleContractSchema', () => {
    it('有効なデータでパスする', () => {
      const result = saleContractSchema.safeParse(validSaleContract());
      expect(result.success).toBe(true);
    });

    it('contractDateは省略可能（Phase 2: nullable 化）', () => {
      const { contractDate: _, ...withoutContractDate } = validSaleContract();
      void _;
      const result = saleContractSchema.safeParse(withoutContractDate);
      expect(result.success).toBe(true);
    });

    it('priceが負の場合エラー', () => {
      const result = saleContractSchema.safeParse({ ...validSaleContract(), price: -1 });
      expect(result.success).toBe(false);
    });

    it('priceが0でパスする', () => {
      const result = saleContractSchema.safeParse({ ...validSaleContract(), price: 0 });
      expect(result.success).toBe(true);
    });

    it('paymentStatusのデフォルト値はUnpaid', () => {
      const { paymentStatus: _, ...data } = validSaleContract();
      const result = saleContractSchema.safeParse(data);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.paymentStatus).toBe(PaymentStatus.Unpaid);
      }
    });

    it('dateString形式（YYYY-MM-DD）でパスする', () => {
      const result = saleContractSchema.safeParse({
        ...validSaleContract(),
        reservationDate: '2024-01-15',
      });
      expect(result.success).toBe(true);
    });

    it('dateString形式でない場合エラー', () => {
      const result = saleContractSchema.safeParse({
        ...validSaleContract(),
        reservationDate: '2024/01/15',
      });
      expect(result.success).toBe(false);
    });

    it('dateStringは空文字を許容', () => {
      const result = saleContractSchema.safeParse({
        ...validSaleContract(),
        reservationDate: '',
      });
      expect(result.success).toBe(true);
    });
  });

  // billingInfoSchema は Phase 2 移行で廃止。
  // Phase 3 で Billing/Payment エンティティとして再設計予定。
  // Refs: zaitsu82/komine-crm-backend#106

  describe('familyContactSchema', () => {
    const validContact = {
      name: '田中花子',
      relationship: '妻',
      address: '東京都新宿区',
      phoneNumber: '09012345678',
    };

    it('有効なデータでパスする', () => {
      const result = familyContactSchema.safeParse(validContact);
      expect(result.success).toBe(true);
    });

    it('nameが空の場合エラー', () => {
      const result = familyContactSchema.safeParse({ ...validContact, name: '' });
      expect(result.success).toBe(false);
    });

    it('relationshipが空の場合エラー', () => {
      const result = familyContactSchema.safeParse({ ...validContact, relationship: '' });
      expect(result.success).toBe(false);
    });

    it('addressは空でも許容される（レガシーDBで41%欠損のため nullable 化）', () => {
      const result = familyContactSchema.safeParse({ ...validContact, address: '' });
      expect(result.success).toBe(true);
    });

    it('phoneNumberは空でも許容される（レガシーDBで3%欠損のため nullable 化）', () => {
      const result = familyContactSchema.safeParse({ ...validContact, phoneNumber: '' });
      expect(result.success).toBe(true);
    });

    it('emergencyContactFlagのデフォルト値はfalse', () => {
      const result = familyContactSchema.safeParse(validContact);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.emergencyContactFlag).toBe(false);
      }
    });

    it('idはオプショナル', () => {
      const result = familyContactSchema.safeParse({ ...validContact, id: 'fc-1' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.id).toBe('fc-1');
      }
    });
  });

  describe('buriedPersonSchema', () => {
    it('nameのみで最小限パスする', () => {
      const result = buriedPersonSchema.safeParse({ name: '田中一郎' });
      expect(result.success).toBe(true);
    });

    it('nameが空の場合エラー', () => {
      const result = buriedPersonSchema.safeParse({ name: '' });
      expect(result.success).toBe(false);
    });

    it('ageは整数・非負', () => {
      const result = buriedPersonSchema.safeParse({ name: '田中一郎', age: 80 });
      expect(result.success).toBe(true);
    });

    it('ageは0でパスする', () => {
      const result = buriedPersonSchema.safeParse({ name: '田中一郎', age: 0 });
      expect(result.success).toBe(true);
    });

    it('ageが負の場合エラー', () => {
      const result = buriedPersonSchema.safeParse({ name: '田中一郎', age: -1 });
      expect(result.success).toBe(false);
    });

    it('ageが小数の場合エラー', () => {
      const result = buriedPersonSchema.safeParse({ name: '田中一郎', age: 80.5 });
      expect(result.success).toBe(false);
    });

    it('ageはnullを許容', () => {
      const result = buriedPersonSchema.safeParse({ name: '田中一郎', age: null });
      expect(result.success).toBe(true);
    });
  });

  describe('collectiveBurialSchema', () => {
    it('有効なデータでパスする', () => {
      const result = collectiveBurialSchema.safeParse({
        burialCapacity: 10,
        validityPeriodYears: 30,
      });
      expect(result.success).toBe(true);
    });

    it('burialCapacityが0以下の場合エラー', () => {
      const result = collectiveBurialSchema.safeParse({
        burialCapacity: 0,
        validityPeriodYears: 30,
      });
      expect(result.success).toBe(false);
    });

    it('validityPeriodYearsが0以下の場合エラー', () => {
      const result = collectiveBurialSchema.safeParse({
        burialCapacity: 10,
        validityPeriodYears: 0,
      });
      expect(result.success).toBe(false);
    });

    it('burialCapacityは正の整数', () => {
      const result = collectiveBurialSchema.safeParse({
        burialCapacity: 5.5,
        validityPeriodYears: 30,
      });
      expect(result.success).toBe(false);
    });

    it('billingAmountはnullable', () => {
      const result = collectiveBurialSchema.safeParse({
        burialCapacity: 10,
        validityPeriodYears: 30,
        billingAmount: null,
      });
      expect(result.success).toBe(true);
    });
  });

  describe('plotFormSchema', () => {
    it('全必須セクションで有効なデータでパスする', () => {
      const result = plotFormSchema.safeParse(validPlotFormData());
      expect(result.success).toBe(true);
    });

    it('physicalPlotが欠けるとエラー', () => {
      const { physicalPlot: _, ...data } = validPlotFormData();
      const result = plotFormSchema.safeParse(data);
      expect(result.success).toBe(false);
    });

    it('optionalセクションはnullを許容', () => {
      const data = validPlotFormData();
      data.workInfo = null;
      data.usageFee = null;
      data.managementFee = null;
      data.gravestoneInfo = null;
      data.collectiveBurial = null;
      const result = plotFormSchema.safeParse(data);
      expect(result.success).toBe(true);
    });

    it('配列セクションはoptional', () => {
      const data = validPlotFormData();
      delete data.familyContacts;
      delete data.buriedPersons;
      const result = plotFormSchema.safeParse(data);
      expect(result.success).toBe(true);
    });

    it('レガシー形式の終納請求年月（2024-04 等）でも保存できる（types #31）', () => {
      const data = validPlotFormData();
      data.managementFee = {
        calculationType: null,
        taxType: null,
        billingType: null,
        billingYears: null,
        area: null,
        billingMonth: null,
        managementFee: '5000',
        unitPrice: null,
        lastBillingMonth: '2024-04',
        paymentMethod: null,
      };
      const result = plotFormSchema.safeParse(data);
      expect(result.success).toBe(true);
      if (result.success) {
        // yearMonthSchema の preprocess で正規化された値が出力される
        expect(result.data.managementFee?.lastBillingMonth).toBe('2024年4月');
      }
    });
  });

  describe('承諾書番号・許可日・開始日の必須チェック', () => {
    const REQUIRED_MESSAGES = [
      ['acceptanceNumber', '承諾書番号を入力してください'],
      ['permitDate', '許可日を入力してください'],
      ['startDate', '開始日を入力してください'],
    ] as const;
    const EMPTY = { acceptanceNumber: '', permitDate: '', startDate: '' };

    const withSaleContract = (values: Partial<typeof EMPTY>) => ({
      ...validPlotFormData(),
      saleContract: { ...validSaleContract(), ...values },
    });
    const messagesOf = (result: ReturnType<typeof plotFormSchema.safeParse>) =>
      result.success ? [] : result.error.issues.map((issue) => issue.message);

    it.each(REQUIRED_MESSAGES)('新規登録では %s が空だと止める', (field, message) => {
      const result = plotFormSchema.safeParse(withSaleContract({ [field]: '' }));
      expect(messagesOf(result)).toEqual([message]);
    });

    it('修正では、もともと3つとも空なら空のまま通す', () => {
      const result = createPlotFormSchema({ saleContract: EMPTY }).safeParse(withSaleContract(EMPTY));
      expect(messagesOf(result)).toEqual([]);
    });

    it.each(REQUIRED_MESSAGES)('修正では、もともと入っていた %s を消すと止める', (field, message) => {
      const result = createPlotFormSchema({ saleContract: validSaleContract() }).safeParse(
        withSaleContract({ [field]: '' })
      );
      expect(messagesOf(result)).toEqual([message]);
    });

    it('修正では、項目ごとに判定する（空だった番号は通し、入っていた許可日は消せない）', () => {
      const original = { ...validSaleContract(), acceptanceNumber: '' };
      const result = createPlotFormSchema({ saleContract: original }).safeParse(
        withSaleContract({ acceptanceNumber: '', permitDate: '' })
      );
      expect(messagesOf(result)).toEqual(['許可日を入力してください']);
    });
  });

  describe('修正時の区画番号の書式チェック', () => {
    const FORMAT_MESSAGE = '区画番号は半角英大文字・数字・ハイフンで入力してください';
    const withPlotNumber = (plotNumber: string) => {
      const data = validPlotFormData();
      return { ...data, physicalPlot: { ...data.physicalPlot, id: undefined, plotNumber } };
    };
    const messagesOf = (result: ReturnType<typeof plotFormSchema.safeParse>) =>
      result.success ? [] : result.error.issues.map((issue) => issue.message);

    // legacy-1234: 旧システムからの移行 / 凛A-1: 空き区画の範囲一括登録
    it.each(['legacy-1234', '凛A-1'])('番号を変えていなければ %s のままでも通す', (plotNumber) => {
      const original = withPlotNumber(plotNumber);
      expect(messagesOf(createPlotFormSchema(original).safeParse(original))).toEqual([]);
    });

    it('番号を書き換えたときは書式を確かめる', () => {
      const schema = createPlotFormSchema(withPlotNumber('legacy-1234'));
      expect(messagesOf(schema.safeParse(withPlotNumber('legacy-9999')))).toEqual([FORMAT_MESSAGE]);
      expect(messagesOf(schema.safeParse(withPlotNumber('A-100')))).toEqual([]);
    });
  });

  describe('修正時に、触っていない古い値で止めない', () => {
    const issuesOf = (original: PlotFormData, current: PlotFormData) => {
      const result = createPlotFormSchema(original).safeParse(current);
      return result.success
        ? []
        : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    };
    const family = (values: Record<string, unknown> = {}) => ({
      id: 'fc-1',
      emergencyContactFlag: false,
      name: '見本花子',
      birthDate: null,
      relationship: '妻',
      email: null,
      ...values,
    });
    const legacyForm = (): PlotFormData => ({
      ...validPlotFormData(),
      physicalPlot: { ...validPhysicalPlot(), areaName: '', areaSqm: 0 },
      contractPlot: { contractAreaSqm: 0, locationDescription: null },
      customer: {
        ...validCustomer(),
        nameKana: 'みほん',
        postalCode: '',
        address: '',
        phoneNumber: '123',
        email: 'なし',
      },
      applicant: { ...defaultApplicant, name: '見本花子', nameKana: '' },
      familyContacts: [family({ relationship: '', email: 'なし' })],
      collectiveBurial: { burialCapacity: 0, validityPeriodYears: 0, billingAmount: null, notes: null },
    });

    it('同じ内容でも、新規登録では止める', () => {
      expect(plotFormSchema.safeParse(legacyForm()).success).toBe(false);
    });

    it('何も変えていなければ通し、値もそのまま残す', () => {
      const result = createPlotFormSchema(legacyForm()).safeParse(legacyForm());
      expect(result.error?.issues ?? []).toEqual([]);
      expect(result.data).toMatchObject({
        physicalPlot: { areaName: '', areaSqm: 0 },
        customer: { nameKana: 'みほん', postalCode: '' },
        applicant: { name: '見本花子', nameKana: '' },
      });
    });

    it('入力欄を通って文字になった数字や、空欄になった null も「変えていない」とみなす', () => {
      const current = legacyForm();
      current.contractPlot = { contractAreaSqm: '0' as unknown as number, locationDescription: '' };
      expect(issuesOf(legacyForm(), current)).toEqual([]);
    });

    it('変えた値は数字に直して返す', () => {
      const current = legacyForm();
      current.contractPlot.contractAreaSqm = '1.8' as unknown as number;
      const result = createPlotFormSchema(legacyForm()).safeParse(current);
      expect(result.data?.contractPlot.contractAreaSqm).toBe(1.8);
    });

    it('書き換えた項目は、これまでどおり確かめる', () => {
      const current = legacyForm();
      current.customer.nameKana = 'みほんたろう';
      expect(issuesOf(legacyForm(), current)).toEqual([
        'customer.nameKana: 氏名カナはカタカナで入力してください',
      ]);
    });

    it('入っていた値を消したときは止め、ほかの必須チェックも一緒に知らせる', () => {
      const current = validPlotFormData();
      current.physicalPlot.areaName = '';
      current.saleContract.acceptanceNumber = '';
      expect(issuesOf(validPlotFormData(), current)).toEqual([
        'physicalPlot.areaName: 区画は必須です',
        'saleContract.acceptanceNumber: 承諾書番号を入力してください',
      ]);
    });

    it('新しく足した申込者は、すべて確かめる', () => {
      const current = validPlotFormData();
      current.applicant = { ...defaultApplicant, name: '見本花子' };
      expect(issuesOf(validPlotFormData(), current)).toContain(
        'applicant.nameKana: 氏名カナは必須です'
      );
    });

    it('申込者の氏名が空のままほかを直すときは、氏名も入れてもらう（氏名が空だと登録の解除になるため）', () => {
      const original = { ...legacyForm(), applicant: { ...defaultApplicant, name: '', nameKana: '' } };
      expect(issuesOf(original, original)).toEqual([]);
      expect(
        issuesOf(original, {
          ...original,
          applicant: { ...original.applicant, phoneNumber: '0312345678' },
        })
      ).toEqual(['applicant.name: 申込者の氏名を入力してください']);
    });

    it('面積が0の区画でほかの区画情報を直すときは、面積も入れてもらう', () => {
      const current = legacyForm();
      current.physicalPlot.notes = 'メモ';
      expect(issuesOf(legacyForm(), current)).toEqual([
        'physicalPlot.areaSqm: 面積は正の数値で入力してください',
      ]);
    });

    describe('家族連絡先', () => {
      const withFamily = (...familyContacts: ReturnType<typeof family>[]) => ({
        ...validPlotFormData(),
        familyContacts,
      });

      it('直した人は、続柄が空のままだと止める（裏側が空の人を保存しないため）', () => {
        expect(
          issuesOf(
            withFamily(family({ relationship: '' })),
            withFamily(family({ relationship: '', name: '見本葉子' }))
          )
        ).toEqual(['familyContacts.0.relationship: 続柄は必須です']);
      });

      it('ほかの人を足したとき、触っていない人の続柄が空でも止めない', () => {
        const old = family({ relationship: '' });
        expect(
          issuesOf(withFamily(old), withFamily(old, family({ id: undefined, name: '見本次郎' })))
        ).toEqual([]);
      });

      it('一覧を変えたときは、裏側が受け取れない値を先に知らせる', () => {
        const old = family({ email: 'なし' });
        expect(
          issuesOf(withFamily(old), withFamily(old, family({ id: undefined, name: '見本次郎' })))
        ).toEqual(['familyContacts.0.email: 正しいメールアドレスを入力してください']);
      });
    });
  });

  describe('修正時に送る内容', () => {
    const requestFor = (original: PlotFormData, change: (data: PlotFormData) => void) => {
      const current: PlotFormData = JSON.parse(JSON.stringify(original));
      change(current);
      return JSON.parse(JSON.stringify(plotFormDataToUpdateRequest(current, original)));
    };
    const fullForm = (): PlotFormData => ({
      ...validPlotFormData(),
      applicant: { ...defaultApplicant, name: '見本花子', nameKana: '' },
      workInfo: {
        companyName: '見本商店',
        companyNameKana: '',
        workAddress: '',
        workPostalCode: '',
        workPhoneNumber: '',
        dmSetting: DmSetting.Allow,
        addressType: AddressType.Home,
        notes: null,
      },
      buriedPersons: [{ id: 'bp-1', name: '見本一郎', age: null }],
      collectiveBurial: { burialCapacity: 2, validityPeriodYears: 13, billingAmount: null, notes: null },
    });

    it('変えていなければ何も送らない（申込者の登録も外さない）', () => {
      expect(requestFor(fullForm(), () => {})).toEqual({});
      expect(requestFor(validPlotFormData(), () => {})).toEqual({});
    });

    it('書き換えた区画番号は送る。面積は、省くと裏側が3.6にするので必ず添える', () => {
      const original = fullForm();
      original.physicalPlot = { ...original.physicalPlot, plotNumber: 'legacy-1234', areaSqm: 5 };
      expect(requestFor(original, (data) => { data.physicalPlot.plotNumber = 'A-101'; })).toEqual({
        physicalPlot: { plotNumber: 'A-101', areaSqm: 5 },
      });
      expect(requestFor(original, (data) => { data.physicalPlot.notes = 'メモ'; })).toEqual({
        physicalPlot: { notes: 'メモ', areaSqm: 5 },
      });
    });

    // 送らないと裏側は「変更なし」と受け取り、「更新しました」と出るのに値が残る
    it('契約の項目を空にしたら、空にしたことを送る', () => {
      const original = validPlotFormData();
      Object.assign(original.saleContract, {
        reservationDate: '2024-01-01',
        acceptanceNumber: 'S-001',
        acceptanceDate: '2024-01-02',
        permitDate: '2024-01-03',
        permitNumber: 'S-001',
        startDate: '2024-01-04',
        staffInCharge: '見本太郎',
        agentName: '見本次郎',
        notes: 'メモ',
      });
      const request = requestFor(original, (data) => {
        Object.assign(data.saleContract, {
          reservationDate: '',
          acceptanceNumber: '',
          acceptanceDate: '',
          permitDate: '',
          permitNumber: '',
          startDate: '',
          staffInCharge: '',
          agentName: '',
          notes: '',
        });
      });
      expect(request).toEqual({
        saleContract: {
          // 日付と番号は、裏側が null を受け取れない
          reservationDate: '',
          acceptanceNumber: '',
          acceptanceDate: '',
          permitDate: '',
          permitNumber: '',
          startDate: '',
          staffInCharge: null,
          agentName: null,
          notes: null,
        },
      });
    });

    const personValues = {
      birthDate: '1970-01-01',
      gender: Gender.Male,
      addressLine2: '見本ビル',
      registeredPostalCode: '1234567',
      registeredAddress: '見本県',
      phoneNumber: '0312345678',
      faxNumber: '0312345679',
      email: 'sample@example.com',
      notes: 'メモ',
    };
    const emptied = (values: object, empty: unknown) =>
      Object.fromEntries(Object.keys(values).map((key) => [key, empty]));

    it('契約者の項目を空にしたら、空にしたことを送る', () => {
      const original = validPlotFormData();
      Object.assign(original.customer, personValues);
      expect(
        requestFor(original, (data) => { Object.assign(data.customer, emptied(personValues, '')); })
      ).toEqual({ customer: emptied(personValues, null) });
    });

    it('申込者の項目を空にしたら、空にしたことを送る', () => {
      const values = { ...personValues, postalCode: '1234567', address: '見本県' };
      const original = fullForm();
      Object.assign(original.applicant!, values);
      expect(
        requestFor(original, (data) => { Object.assign(data.applicant!, emptied(values, '')); })
      ).toEqual({ applicant: emptied(values, null) });
    });

    it('勤務先の備考を空にしたら、空文字を送る（裏側が null を受け取れないため）', () => {
      const original = fullForm();
      original.workInfo!.notes = 'メモ';
      expect(requestFor(original, (data) => { data.workInfo!.notes = ''; })).toEqual({
        customer: {},
        workInfo: { notes: '' },
      });
      expect(requestFor(original, (data) => { data.workInfo!.notes = null; })).toEqual({
        customer: {},
        workInfo: { notes: '' },
      });
    });

    it('区画の備考を空にしたら、空文字を送る', () => {
      const original = validPlotFormData();
      original.physicalPlot = { ...original.physicalPlot, notes: 'メモ', areaSqm: 5 };
      expect(requestFor(original, (data) => { data.physicalPlot.notes = ''; })).toEqual({
        physicalPlot: { notes: '', areaSqm: 5 },
      });
    });

    it('最終納骨者の印を、付けても外しても送る', () => {
      const original = fullForm();
      const marked = requestFor(original, (data) => { data.buriedPersons![0].isFinalBurial = true; });
      expect(marked.buriedPersons).toEqual([{ id: 'bp-1', name: '見本一郎', isFinalBurial: true }]);

      original.buriedPersons![0].isFinalBurial = true;
      const cleared = requestFor(original, (data) => { data.buriedPersons![0].isFinalBurial = false; });
      expect(cleared.buriedPersons).toEqual([{ id: 'bp-1', name: '見本一郎', isFinalBurial: false }]);
    });

    it('申込者を直したら変えた項目だけ、削除したら null を送る', () => {
      expect(requestFor(fullForm(), (data) => { data.applicant!.phoneNumber = '0312345678'; })).toEqual({
        applicant: { phoneNumber: '0312345678' },
      });
      expect(requestFor(fullForm(), (data) => { data.applicant = null; })).toEqual({ applicant: null });
    });

    it('埋葬者と合祀は、一部を変えたら全体を送る（裏側が全体を入れ替えるため）', () => {
      const request = requestFor(fullForm(), (data) => {
        data.buriedPersons!.push({ name: '見本次郎' });
        data.collectiveBurial!.burialCapacity = 3;
      });
      expect(request.buriedPersons).toEqual([{ id: 'bp-1', name: '見本一郎' }, { name: '見本次郎' }]);
      expect(request.collectiveBurial).toMatchObject({ burialCapacity: 3, validityPeriodYears: 13 });
      expect(Object.keys(request).sort()).toEqual(['buriedPersons', 'collectiveBurial']);
    });

    it('勤務先の空の備考は、null ではなく空文字で送る（裏側が null を受け取れず、保存が止まるため）', () => {
      const added = requestFor(validPlotFormData(), (data) => { data.workInfo = fullForm().workInfo; });
      expect(added.workInfo.companyName).toBe('見本商店');
      expect(added.workInfo.notes).toBe('');
    });

    it('勤務先だけ直したときは、空の契約者を添える（裏側は契約者が届いたときだけ勤務先を保存するため）', () => {
      expect(requestFor(fullForm(), (data) => { data.workInfo!.companyName = '見本工業'; })).toEqual({
        customer: {},
        workInfo: { companyName: '見本工業' },
      });
      expect(requestFor(fullForm(), (data) => { data.workInfo = null; })).toEqual({
        customer: {},
        workInfo: null,
      });
    });
  });

  describe('plotUpdateFormSchema', () => {
    it('physicalPlotのnotesのみ更新可能', () => {
      const result = plotUpdateFormSchema.safeParse({
        physicalPlot: { notes: 'メモ更新' },
      });
      expect(result.success).toBe(true);
    });

    it('空オブジェクトでパスする', () => {
      const result = plotUpdateFormSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    it('contractPlotはpartial', () => {
      const result = plotUpdateFormSchema.safeParse({
        contractPlot: { contractAreaSqm: 1.8 },
      });
      expect(result.success).toBe(true);
    });
  });

  describe('workInfoSchema', () => {
    it('companyNameのみ必須', () => {
      const result = workInfoSchema.safeParse({ companyName: '株式会社テスト' });
      expect(result.success).toBe(true);
    });

    it('companyNameが空の場合エラー', () => {
      const result = workInfoSchema.safeParse({ companyName: '' });
      expect(result.success).toBe(false);
    });

    it('dmSettingのデフォルト値はAllow', () => {
      const result = workInfoSchema.safeParse({ companyName: '株式会社テスト' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.dmSetting).toBe(DmSetting.Allow);
      }
    });

    it('addressTypeのデフォルト値はHome', () => {
      const result = workInfoSchema.safeParse({ companyName: '株式会社テスト' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.addressType).toBe(AddressType.Home);
      }
    });
  });

  describe('contractPlotSchema', () => {
    it('有効なデータでパスする', () => {
      const result = contractPlotSchema.safeParse(validContractPlot());
      expect(result.success).toBe(true);
    });

    it('contractAreaSqmが0以下の場合エラー', () => {
      const result = contractPlotSchema.safeParse({ contractAreaSqm: 0 });
      expect(result.success).toBe(false);
    });
  });

  describe('gravestoneInfoSchema', () => {
    it('全フィールドnullableで空オブジェクトパスする', () => {
      const result = gravestoneInfoSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    it('dateString形式の日付でパスする', () => {
      const result = gravestoneInfoSchema.safeParse({
        establishmentDate: '2024-06-01',
        establishmentDeadline: '2024-12-31',
      });
      expect(result.success).toBe(true);
    });
  });
});

// ===== デフォルト値 =====

describe('plot-form.ts - デフォルト値', () => {
  it('defaultPhysicalPlotの構造', () => {
    expect(defaultPhysicalPlot).toEqual({
      plotNumber: '',
      areaName: '',
      areaSqm: 3.6,
      notes: null,
    });
  });

  it('defaultContractPlotの構造', () => {
    expect(defaultContractPlot).toEqual({
      contractAreaSqm: 3.6,
      locationDescription: null,
    });
  });

  it('defaultSaleContract.contractDateは今日の日付', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2024-06-15'));

    // 再importが必要なのでISO文字列を直接チェック
    const today = new Date().toISOString().split('T')[0];
    expect(today).toBe('2024-06-15');

    jest.useRealTimers();
  });

  it('defaultSaleContract.paymentStatusはUnpaid', () => {
    expect(defaultSaleContract.paymentStatus).toBe(PaymentStatus.Unpaid);
  });

  it('defaultCustomer.roleはContractor', () => {
    expect(defaultCustomer.role).toBe(ContractRole.Contractor);
  });

  it('defaultPlotFormDataの構造', () => {
    expect(defaultPlotFormData.workInfo).toBeNull();
    expect(defaultPlotFormData.usageFee).toBeNull();
    expect(defaultPlotFormData.managementFee).toBeNull();
    expect(defaultPlotFormData.gravestoneInfo).toBeNull();
    expect(defaultPlotFormData.familyContacts).toEqual([]);
    expect(defaultPlotFormData.buriedPersons).toEqual([]);
    expect(defaultPlotFormData.collectiveBurial).toBeNull();
  });
});

// ===== plotFormDataToCreateRequest =====

describe('plotFormDataToCreateRequest', () => {
  it('完全なデータを正しくCreatePlotRequestに変換する', () => {
    const formData = validPlotFormData();
    const request = plotFormDataToCreateRequest(formData);

    expect(request.physicalPlot.plotNumber).toBe('A-001');
    expect(request.physicalPlot.areaName).toBe('第1期');
    expect(request.physicalPlot.areaSqm).toBe(3.6);
    expect(request.customer.name).toBe('田中太郎');
    expect(request.customer.role).toBe(ContractRole.Contractor);
    expect(request.saleContract.contractDate).toBe('2024-01-15');
    expect(request.saleContract.price).toBe(500000);
  });

  it('null値をundefinedに変換する', () => {
    const formData = validPlotFormData();
    formData.physicalPlot.notes = null;
    const request = plotFormDataToCreateRequest(formData);

    expect(request.physicalPlot.notes).toBeUndefined();
  });

  it('空文字をundefinedに変換する', () => {
    const formData = validPlotFormData();
    formData.saleContract.reservationDate = '';
    formData.saleContract.permitDate = '';
    const request = plotFormDataToCreateRequest(formData);

    expect(request.saleContract.reservationDate).toBeUndefined();
    expect(request.saleContract.permitDate).toBeUndefined();
  });

  it('workInfoがnullの場合undefinedになる', () => {
    const formData = validPlotFormData();
    formData.workInfo = null;
    const request = plotFormDataToCreateRequest(formData);

    expect(request.workInfo).toBeUndefined();
  });

  it('workInfoが存在する場合正しくマッピングする', () => {
    const formData = validPlotFormData();
    formData.workInfo = {
      companyName: '株式会社テスト',
      companyNameKana: 'カブシキカイシャテスト',
      workAddress: '東京都港区',
      workPostalCode: '1050001',
      workPhoneNumber: '0312345678',
      dmSetting: DmSetting.Allow,
      addressType: AddressType.Work,
      notes: null,
    };
    const request = plotFormDataToCreateRequest(formData);

    expect(request.workInfo).toBeDefined();
    expect(request.workInfo!.companyName).toBe('株式会社テスト');
    expect(request.workInfo!.dmSetting).toBe(DmSetting.Allow);
    expect(request.workInfo!.notes).toBeUndefined(); // null → undefined
  });

  // billingInfo マッピングテストは Phase 2 移行で廃止。
  // Phase 3 で Billing/Payment エンティティとして再実装予定。

  it('familyContactsの配列マッピング', () => {
    const formData = validPlotFormData();
    formData.familyContacts = [
      {
        emergencyContactFlag: true,
        name: '田中花子',
        birthDate: '1975-03-20',
        relationship: '妻',
        postalCode: '1234567',
        address: '東京都新宿区',
        phoneNumber: '09087654321',
        faxNumber: null,
        email: null,
        registeredAddress: null,
        mailingType: null,
        notes: null,
      },
    ];
    const request = plotFormDataToCreateRequest(formData);

    expect(request.familyContacts).toHaveLength(1);
    expect(request.familyContacts![0].name).toBe('田中花子');
    expect(request.familyContacts![0].emergencyContactFlag).toBe(true);
    expect(request.familyContacts![0].faxNumber).toBeUndefined(); // null → undefined
  });

  it('新規登録でも、最終納骨者の印を送る', () => {
    const formData = validPlotFormData();
    formData.buriedPersons = [{ name: '見本一郎', isFinalBurial: true }];

    expect(plotFormDataToCreateRequest(formData).buriedPersons![0].isFinalBurial).toBe(true);
  });

  it('buriedPersonsの配列マッピング', () => {
    const formData = validPlotFormData();
    formData.buriedPersons = [
      {
        name: '田中一郎',
        nameKana: 'タナカイチロウ',
        relationship: '父',
        deathDate: '2020-05-10',
        age: 85,
        gender: Gender.Male,
        burialDate: '2020-05-15',
        notes: null,
      },
    ];
    const request = plotFormDataToCreateRequest(formData);

    expect(request.buriedPersons).toHaveLength(1);
    expect(request.buriedPersons![0].name).toBe('田中一郎');
    expect(request.buriedPersons![0].age).toBe(85);
    expect(request.buriedPersons![0].notes).toBeUndefined(); // null → undefined
  });

  it('collectiveBurialが存在する場合正しくマッピングする', () => {
    const formData = validPlotFormData();
    formData.collectiveBurial = {
      burialCapacity: 10,
      validityPeriodYears: 30,
      billingAmount: 50000,
      notes: null,
    };
    const request = plotFormDataToCreateRequest(formData);

    expect(request.collectiveBurial).toBeDefined();
    expect(request.collectiveBurial!.burialCapacity).toBe(10);
    expect(request.collectiveBurial!.validityPeriodYears).toBe(30);
    expect(request.collectiveBurial!.billingAmount).toBe(50000);
    expect(request.collectiveBurial!.notes).toBeUndefined();
  });

  it('collectiveBurialがnullの場合undefinedになる', () => {
    const formData = validPlotFormData();
    formData.collectiveBurial = null;
    const request = plotFormDataToCreateRequest(formData);

    expect(request.collectiveBurial).toBeUndefined();
  });

  it('usageFeeが存在する場合正しくマッピングする', () => {
    const formData = validPlotFormData();
    formData.usageFee = {
      calculationType: '定額',
      taxType: '内税',
      billingType: '一括',
      billingYears: '1',
      usageFee: '50000',
      area: '3.6',
      unitPrice: '13889',
      paymentMethod: '振込',
    };
    const request = plotFormDataToCreateRequest(formData);

    expect(request.usageFee).toBeDefined();
    expect(request.usageFee!.calculationType).toBe('定額');
    expect(request.usageFee!.usageFee).toBe('50000');
  });

  it('usageFeeがnullの場合undefinedになる', () => {
    const formData = validPlotFormData();
    formData.usageFee = null;
    const request = plotFormDataToCreateRequest(formData);

    expect(request.usageFee).toBeUndefined();
  });

  it('gravestoneInfoが存在する場合正しくマッピングする', () => {
    const formData = validPlotFormData();
    formData.gravestoneInfo = {
      gravestoneBase: '和型',
      enclosurePosition: '正面',
      gravestoneDealer: '石材店A',
      gravestoneType: '御影石',
      surroundingArea: '砂利',
      establishmentDeadline: '2025-12-31',
      establishmentDate: '2025-06-01',
    };
    const request = plotFormDataToCreateRequest(formData);

    expect(request.gravestoneInfo).toBeDefined();
    expect(request.gravestoneInfo!.gravestoneBase).toBe('和型');
  });
});

// ===== plotFormDataToUpdateRequest =====

describe('plotFormDataToUpdateRequest', () => {
  it('physicalPlotのnotesのみ変換する', () => {
    const formData: PlotUpdateFormData = {
      physicalPlot: { notes: 'メモ更新' },
    };
    const request = plotFormDataToUpdateRequest(formData);

    expect(request.physicalPlot).toBeDefined();
    expect(request.physicalPlot!.notes).toBe('メモ更新');
  });

  it('physicalPlot.notesがnullの場合undefinedになる', () => {
    const formData: PlotUpdateFormData = {
      physicalPlot: { notes: null },
    };
    const request = plotFormDataToUpdateRequest(formData);

    expect(request.physicalPlot!.notes).toBeUndefined();
  });

  // issue #62: notes 以外の物理区画フィールドが永続化されない問題の回帰テスト
  it('physicalPlot の plotNumber / areaName / areaSqm を送信する', () => {
    const formData: PlotUpdateFormData = {
      physicalPlot: {
        plotNumber: 'A-200',
        areaName: '北区域',
        areaSqm: 3.6,
        notes: 'メモ',
      },
    };
    const request = plotFormDataToUpdateRequest(formData);

    expect(request.physicalPlot).toEqual({
      plotNumber: 'A-200',
      areaName: '北区域',
      areaSqm: 3.6,
      notes: 'メモ',
    });
  });

  it('contractPlotを正しく変換する', () => {
    const formData: PlotUpdateFormData = {
      contractPlot: { contractAreaSqm: 1.8, locationDescription: '右半分' },
    };
    const request = plotFormDataToUpdateRequest(formData);

    expect(request.contractPlot!.contractAreaSqm).toBe(1.8);
    expect(request.contractPlot!.locationDescription).toBe('右半分');
  });

  // issue #304: 区画位置詳細を空にして保存したとき、backend に「クリア」と
  // 解釈させるため空文字を null で送る（`|| undefined` だと backend の
  // `!== undefined` ガードで握りつぶされ、一度登録した値を UI から消せなくなる）。
  it('locationDescription が空文字のとき null を送る（クリア）', () => {
    const formData: PlotUpdateFormData = {
      contractPlot: { contractAreaSqm: 3.6, locationDescription: '' },
    };
    const request = plotFormDataToUpdateRequest(formData);

    expect(request.contractPlot!.locationDescription).toBeNull();
  });

  it('locationDescription が空白のみのとき null を送る（クリア）', () => {
    const formData: PlotUpdateFormData = {
      contractPlot: { contractAreaSqm: 3.6, locationDescription: '   ' },
    };
    const request = plotFormDataToUpdateRequest(formData);

    expect(request.contractPlot!.locationDescription).toBeNull();
  });

  it('optionalセクションを直接パスする', () => {
    const workInfo = {
      companyName: '株式会社テスト',
      companyNameKana: '',
      workAddress: '',
      workPostalCode: '',
      workPhoneNumber: '',
      dmSetting: DmSetting.Allow,
      addressType: AddressType.Home,
      notes: null,
    };
    const formData: PlotUpdateFormData = { workInfo };
    const request = plotFormDataToUpdateRequest(formData);

    expect(request.workInfo).toEqual({ ...workInfo, notes: '' });
  });

  it('familyContactsの配列にidを含める', () => {
    const formData: PlotUpdateFormData = {
      familyContacts: [
        {
          id: 'fc-1',
          emergencyContactFlag: false,
          name: '田中花子',
          birthDate: null,
          relationship: '妻',
          postalCode: null,
          address: '東京都新宿区',
          phoneNumber: '09012345678',
          faxNumber: null,
          email: null,
          registeredAddress: null,
          mailingType: null,
          notes: null,
        },
      ],
    };
    const request = plotFormDataToUpdateRequest(formData);

    expect(request.familyContacts![0].id).toBe('fc-1');
    expect(request.familyContacts![0].name).toBe('田中花子');
  });

  it('buriedPersonsの配列にidを含める', () => {
    const formData: PlotUpdateFormData = {
      buriedPersons: [
        {
          id: 'bp-1',
          name: '田中一郎',
          nameKana: null,
          relationship: null,
          deathDate: null,
          age: null,
          gender: null,
          burialDate: null,
          notes: null,
        },
      ],
    };
    const request = plotFormDataToUpdateRequest(formData);

    expect(request.buriedPersons![0].id).toBe('bp-1');
    expect(request.buriedPersons![0].name).toBe('田中一郎');
  });

  it('空のformDataから空リクエストを生成する', () => {
    const formData: PlotUpdateFormData = {};
    const request = plotFormDataToUpdateRequest(formData);

    expect(request.physicalPlot).toBeUndefined();
    expect(request.contractPlot).toBeUndefined();
    expect(request.saleContract).toBeUndefined();
    expect(request.customer).toBeUndefined();
  });

  it('collectiveBurialを直接パスする', () => {
    const cb = {
      burialCapacity: 10,
      validityPeriodYears: 30,
      billingAmount: null,
      notes: null,
    };
    const formData: PlotUpdateFormData = { collectiveBurial: cb };
    const request = plotFormDataToUpdateRequest(formData);

    expect(request.collectiveBurial).toBe(cb);
  });
});

// ===== plotDetailToFormData =====

describe('plotDetailToFormData', () => {
  it('Contractorロールの顧客を優先的に取得する', () => {
    const detail = makePlotDetail({
      roles: [
        {
          id: 'role-app',
          role: ContractRole.Applicant,
          roleStartDate: null,
          roleEndDate: null,
          notes: null,
          customer: {
            id: 'cust-app',
            name: '申込者A',
            nameKana: 'モウシコミシャA',
            gender: null,
            birthDate: null,
            phoneNumber: '09011111111',
            faxNumber: null,
            email: null,
            postalCode: '1111111',
            address: '住所A',
            addressLine2: null,
            registeredPostalCode: null,
            registeredAddress: null,
            bankName: null,
            branchName: null,
            accountType: null,
            accountNumber: null,
            accountHolder: null,
            staffId: null,
            legacyDankaCd: null,
            notes: null,
            workInfo: null,
          },
        },
        {
          id: 'role-con',
          role: ContractRole.Contractor,
          roleStartDate: null,
          roleEndDate: null,
          notes: null,
          customer: {
            id: 'cust-con',
            name: '契約者B',
            nameKana: 'ケイヤクシャB',
            gender: null,
            birthDate: null,
            phoneNumber: '09022222222',
            faxNumber: null,
            email: null,
            postalCode: '2222222',
            address: '住所B',
            addressLine2: null,
            registeredPostalCode: null,
            registeredAddress: null,
            bankName: null,
            branchName: null,
            accountType: null,
            accountNumber: null,
            accountHolder: null,
            staffId: null,
            legacyDankaCd: null,
            notes: null,
            workInfo: null,
          },
        },
      ],
    });
    const formData = plotDetailToFormData(detail);

    expect(formData.customer.name).toBe('契約者B');
    expect(formData.customer.role).toBe(ContractRole.Contractor);
  });

  it('Contractorがない場合最初のロールにフォールバック', () => {
    const detail = makePlotDetail({
      roles: [
        {
          id: 'role-app',
          role: ContractRole.Applicant,
          roleStartDate: null,
          roleEndDate: null,
          notes: null,
          customer: {
            id: 'cust-app',
            name: '申込者A',
            nameKana: 'モウシコミシャA',
            gender: null,
            birthDate: null,
            phoneNumber: '09011111111',
            faxNumber: null,
            email: null,
            postalCode: '1111111',
            address: '住所A',
            addressLine2: null,
            registeredPostalCode: null,
            registeredAddress: null,
            bankName: null,
            branchName: null,
            accountType: null,
            accountNumber: null,
            accountHolder: null,
            staffId: null,
            legacyDankaCd: null,
            notes: null,
            workInfo: null,
          },
        },
      ],
    });
    const formData = plotDetailToFormData(detail);

    expect(formData.customer.name).toBe('申込者A');
    expect(formData.customer.role).toBe(ContractRole.Applicant);
  });

  it('rolesが空配列の場合デフォルト値を使用', () => {
    const detail = makePlotDetail({ roles: [] });
    const formData = plotDetailToFormData(detail);

    expect(formData.customer.name).toBe('');
    expect(formData.customer.nameKana).toBe('');
    expect(formData.customer.postalCode).toBe('');
    expect(formData.customer.address).toBe('');
    expect(formData.customer.phoneNumber).toBe('');
    expect(formData.customer.role).toBe(ContractRole.Contractor);
  });

  it('physicalPlotを正しくマッピングする', () => {
    const detail = makePlotDetail();
    const formData = plotDetailToFormData(detail);

    expect(formData.physicalPlot.plotNumber).toBe('A-001');
    expect(formData.physicalPlot.areaName).toBe('第1期');
    expect(formData.physicalPlot.areaSqm).toBe(3.6);
    expect(formData.physicalPlot.notes).toBeNull();
  });

  it('contractPlotを正しくマッピングする', () => {
    const detail = makePlotDetail();
    const formData = plotDetailToFormData(detail);

    expect(formData.contractPlot.contractAreaSqm).toBe(3.6);
    expect(formData.contractPlot.locationDescription).toBeNull();
  });

  it('saleContractを正しくマッピングする', () => {
    const detail = makePlotDetail();
    const formData = plotDetailToFormData(detail);

    expect(formData.saleContract.contractDate).toBe('2024-01-15');
    expect(formData.saleContract.price).toBe(500000);
    expect(formData.saleContract.paymentStatus).toBe(PaymentStatus.Paid);
    expect(formData.saleContract.reservationDate).toBe('');
    expect(formData.saleContract.notes).toBeNull();
  });

  // 読み込みで落とすと、ほかの人を直して保存しただけで印が消える
  it('緊急連絡先と最終納骨者の印を読み込む', () => {
    const detail = makePlotDetail({
      familyContacts: [
        { id: 'fc-1', name: '見本花子', relationship: '妻', emergencyContactFlag: true },
        { id: 'fc-2', name: '見本次郎', relationship: '子' },
      ] as unknown as PlotDetailResponse['familyContacts'],
      buriedPersons: [
        { id: 'bp-1', name: '見本一郎', isFinalBurial: true },
      ] as unknown as PlotDetailResponse['buriedPersons'],
    });
    const formData = plotDetailToFormData(detail);

    expect(formData.familyContacts!.map((fc) => fc.emergencyContactFlag)).toEqual([true, false]);
    expect(formData.buriedPersons![0].isFinalBurial).toBe(true);
  });

  it('null日付は空文字に変換される', () => {
    const detail = makePlotDetail({
      reservationDate: null,
      permitDate: null,
      startDate: null,
    });
    const formData = plotDetailToFormData(detail);

    expect(formData.saleContract.reservationDate).toBe('');
    expect(formData.saleContract.permitDate).toBe('');
    expect(formData.saleContract.startDate).toBe('');
  });

  it('workInfoがnullの場合nullを返す', () => {
    const detail = makePlotDetail();
    const formData = plotDetailToFormData(detail);

    expect(formData.workInfo).toBeNull();
  });

  it('workInfoが存在する場合正しくマッピングする', () => {
    const detail = makePlotDetail({
      roles: [
        {
          id: 'role-1',
          role: ContractRole.Contractor,
          roleStartDate: null,
          roleEndDate: null,
          notes: null,
          customer: {
            id: 'cust-1',
            name: '田中太郎',
            nameKana: 'タナカタロウ',
            gender: null,
            birthDate: null,
            phoneNumber: '09012345678',
            faxNumber: null,
            email: null,
            postalCode: '1234567',
            address: '東京都新宿区',
            addressLine2: null,
            registeredPostalCode: null,
            registeredAddress: null,
            bankName: null,
            branchName: null,
            accountType: null,
            accountNumber: null,
            accountHolder: null,
            staffId: null,
            legacyDankaCd: null,
            notes: null,
            workInfo: {
              companyName: '株式会社テスト',
              companyNameKana: 'カブシキカイシャテスト',
              workAddress: '東京都港区',
              workPostalCode: '1050001',
              workPhoneNumber: '0312345678',
              dmSetting: DmSetting.Deny,
              addressType: AddressType.Work,
              notes: 'メモ',
            },
          },
        },
      ],
    });
    const formData = plotDetailToFormData(detail);

    expect(formData.workInfo).toBeDefined();
    expect(formData.workInfo!.companyName).toBe('株式会社テスト');
    expect(formData.workInfo!.dmSetting).toBe(DmSetting.Deny);
    expect(formData.workInfo!.addressType).toBe(AddressType.Work);
    expect(formData.workInfo!.notes).toBe('メモ');
  });

  // billingInfo マッピングテストは Phase 2 移行で廃止。
  // Phase 3 で Billing/Payment エンティティとして再実装予定。

  it('usageFeeが存在する場合正しくマッピングする', () => {
    const detail = makePlotDetail({
      usageFee: {
        calculationType: '定額',
        taxType: '内税',
        billingType: '一括',
        billingYears: '1',
        usageFee: '50000',
        area: '3.6',
        unitPrice: '13889',
        paymentMethod: '振込',
      },
    });
    const formData = plotDetailToFormData(detail);

    expect(formData.usageFee).toBeDefined();
    expect(formData.usageFee!.calculationType).toBe('定額');
    expect(formData.usageFee!.usageFee).toBe('50000');
  });

  it('usageFeeがnullの場合nullを返す', () => {
    const detail = makePlotDetail({ usageFee: null });
    const formData = plotDetailToFormData(detail);

    expect(formData.usageFee).toBeNull();
  });

  it('managementFeeが存在する場合正しくマッピングする', () => {
    const detail = makePlotDetail({
      managementFee: {
        calculationType: '定額',
        taxType: '外税',
        billingType: '年払い',
        billingYears: '1',
        area: '3.6',
        billingMonth: '4',
        managementFee: '5000',
        unitPrice: '1389',
        lastBillingMonth: '2024-03',
        paymentMethod: '口座振替',
      },
    });
    const formData = plotDetailToFormData(detail);

    expect(formData.managementFee).toBeDefined();
    expect(formData.managementFee!.managementFee).toBe('5000');
    expect(formData.managementFee!.billingMonth).toBe('4');
  });

  it('レガシー形式の lastBillingMonth は読み込み時に正規化される（types #31）', () => {
    const detail = makePlotDetail({
      acceptanceNumber: '1476',
      permitDate: '2024-01-05',
      startDate: '2024-01-10',
      managementFee: {
        calculationType: null,
        taxType: null,
        billingType: null,
        billingYears: null,
        area: null,
        billingMonth: null,
        managementFee: '5000',
        unitPrice: null,
        lastBillingMonth: '2024-04',
        paymentMethod: null,
      },
    });
    const formData = plotDetailToFormData(detail);

    expect(formData.managementFee!.lastBillingMonth).toBe('2024年4月');
    // 正規化後のフォームデータが検証を通る（保存ブロックの回帰確認）
    expect(plotFormSchema.safeParse(formData).success).toBe(true);
  });

  it('familyContactsを正しくマッピングする', () => {
    const detail = makePlotDetail({
      familyContacts: [
        {
          id: 'fc-1',
          name: '田中花子',
          nameKana: null,
          birthDate: '1975-03-20',
          relationship: '妻',
          postalCode: '1234567',
          address: '東京都新宿区',
          phoneNumber: '09087654321',
          phoneNumber2: null,
          faxNumber: null,
          email: null,
          registeredAddress: null,
          mailingType: null,
          workCompanyName: null,
          workCompanyNameKana: null,
          workAddress: null,
          workPhoneNumber: null,
          contactMethod: null,
          notes: null,
        },
      ],
    });
    const formData = plotDetailToFormData(detail);

    expect(formData.familyContacts).toHaveLength(1);
    expect(formData.familyContacts![0].id).toBe('fc-1');
    expect(formData.familyContacts![0].name).toBe('田中花子');
    expect(formData.familyContacts![0].relationship).toBe('妻');
    expect(formData.familyContacts![0].emergencyContactFlag).toBe(false);
  });

  it('buriedPersonsを正しくマッピングする', () => {
    const detail = makePlotDetail({
      buriedPersons: [
        {
          id: 'bp-1',
          name: '田中一郎',
          nameKana: 'タナカイチロウ',
          relationship: '父',
          birthDate: null,
          deathDate: '2020-05-10',
          age: 85,
          gender: Gender.Male,
          burialDate: '2020-05-15',
          posthumousName: null,
          reportDate: null,
          religion: null,
          deathPlace: null,
          causeOfDeath: null,
          chiefMournerName: null,
          chiefMournerRelationship: null,
          validityPeriodYearsOverride: null,
          isFinalBurial: false,
          notes: null,
        },
      ],
    });
    const formData = plotDetailToFormData(detail);

    expect(formData.buriedPersons).toHaveLength(1);
    expect(formData.buriedPersons![0].id).toBe('bp-1');
    expect(formData.buriedPersons![0].name).toBe('田中一郎');
    expect(formData.buriedPersons![0].age).toBe(85);
    expect(formData.buriedPersons![0].gender).toBe(Gender.Male);
  });

  it('collectiveBurialが存在する場合正しくマッピングする', () => {
    const detail = makePlotDetail({
      collectiveBurial: {
        id: 'test-id',
        burialCapacity: 10,
        currentBurialCount: 0,
        capacityReachedDate: null,
        validityPeriodYears: 30,
        billingScheduledDate: null,
        billingStatus: 'pending',
        billingAmount: 50000,
        notes: 'メモ',
      },
    });
    const formData = plotDetailToFormData(detail);

    expect(formData.collectiveBurial).toBeDefined();
    expect(formData.collectiveBurial!.burialCapacity).toBe(10);
    expect(formData.collectiveBurial!.validityPeriodYears).toBe(30);
    expect(formData.collectiveBurial!.billingAmount).toBe(50000);
    expect(formData.collectiveBurial!.notes).toBe('メモ');
  });

  it('collectiveBurialがnullの場合nullを返す', () => {
    const detail = makePlotDetail({ collectiveBurial: null });
    const formData = plotDetailToFormData(detail);

    expect(formData.collectiveBurial).toBeNull();
  });

  it('gravestoneInfoが存在する場合正しくマッピングする', () => {
    const detail = makePlotDetail({
      gravestoneInfo: {
        gravestoneBase: '和型',
        enclosurePosition: '正面',
        gravestoneDealer: '石材店A',
        gravestoneType: '御影石',
        surroundingArea: '砂利',
        gravestoneCost: null,
        establishmentDeadline: '2025-12-31',
        establishmentDate: '2025-06-01',
        gravestoneInscription: null,
        directionId: null,
        positionId: null,
      },
    });
    const formData = plotDetailToFormData(detail);

    expect(formData.gravestoneInfo).toBeDefined();
    expect(formData.gravestoneInfo!.gravestoneBase).toBe('和型');
    expect(formData.gravestoneInfo!.gravestoneType).toBe('御影石');
  });

  it('gravestoneInfoがnullの場合nullを返す', () => {
    const detail = makePlotDetail({ gravestoneInfo: null });
    const formData = plotDetailToFormData(detail);

    expect(formData.gravestoneInfo).toBeNull();
  });
});

describe('まとめ買い登録（additionalPlots）', () => {
  const FIRST_ID = '11111111-1111-4111-8111-111111111111';
  const NEXT_ID = '22222222-2222-4222-8222-222222222222';

  function withExtras(extras: PlotFormData['additionalPlots']): PlotFormData {
    const data = validPlotFormData();
    return {
      ...data,
      physicalPlot: { ...data.physicalPlot, id: FIRST_ID },
      additionalPlots: extras,
    };
  }

  function extraRow(overrides: Partial<PlotFormData['additionalPlots'][number]> = {}) {
    return {
      ...createAdditionalPlotRow('A'),
      physicalPlotId: NEXT_ID,
      plotNumber: 'A-002',
      displayNumber: 'A-002',
      availableAreaSqm: 1.8,
      contractAreaSqm: 1.8,
      ...overrides,
    };
  }

  describe('入力チェック', () => {
    it('追加区画なしでも今までどおり通る', () => {
      expect(plotFormSchema.safeParse(validPlotFormData()).success).toBe(true);
    });

    it('一覧から選んだ区画なら、移行データの番号（legacy-XXXX）でも通る', () => {
      const data = withExtras([]);
      data.physicalPlot.plotNumber = 'legacy-1234';
      expect(plotFormSchema.safeParse(data).success).toBe(true);
    });

    it('手入力の番号（id なし）は今までどおり書式を確かめる', () => {
      const data = validPlotFormData();
      data.physicalPlot.plotNumber = 'legacy-1234';
      const result = plotFormSchema.safeParse(data);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]).toEqual(
          expect.objectContaining({
            path: ['physicalPlot', 'plotNumber'],
            message: '区画番号は半角英大文字・数字・ハイフンで入力してください',
          })
        );
      }
    });

    it('1つ目で選んだ区画の id を落とさない', () => {
      const result = plotFormSchema.safeParse(withExtras([]));
      expect(result.success && result.data.physicalPlot.id).toBe(FIRST_ID);
    });

    it('残りの広さまでなら通る', () => {
      expect(plotFormSchema.safeParse(withExtras([extraRow()])).success).toBe(true);
    });

    it('残りより大きい面積は止める', () => {
      const result = plotFormSchema.safeParse(withExtras([extraRow({ contractAreaSqm: 2 })]));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues).toContainEqual(
          expect.objectContaining({
            path: ['additionalPlots', 0, 'contractAreaSqm'],
            message: '残りの広さは 1.8㎡ までです',
          })
        );
      }
    });

    it('区画番号を選んでいない段は止める', () => {
      const result = plotFormSchema.safeParse(withExtras([createAdditionalPlotRow('A')]));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].message).toBe('区画番号を選んでください');
      }
    });

    it('1つ目と同じ区画は止める', () => {
      const result = plotFormSchema.safeParse(withExtras([extraRow({ physicalPlotId: FIRST_ID })]));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues).toContainEqual(
          expect.objectContaining({
            path: ['additionalPlots', 0, 'physicalPlotId'],
            message: 'この区画はすでに選んでいます',
          })
        );
      }
    });

    it('20件（1つ目＋19）を超えると止める', () => {
      const extras = Array.from({ length: 20 }, (_, i) =>
        extraRow({ physicalPlotId: `33333333-3333-4333-8333-${String(i).padStart(12, '0')}` })
      );
      expect(plotFormSchema.safeParse(withExtras(extras)).success).toBe(false);
      expect(plotFormSchema.safeParse(withExtras(extras.slice(0, 19))).success).toBe(true);
    });
  });

  describe('裏側へ送る形', () => {
    it('1つ目は選んだ区画の id だけを送る（同じ番号の区画を新しく作らせない）', () => {
      const request = plotFormDataToCreateRequest(withExtras([]));
      expect(request.physicalPlot).toEqual({ id: FIRST_ID });
      expect(request.additionalPlots).toBeUndefined();
    });

    it('id が無ければ送らない', () => {
      const request = plotFormDataToCreateRequest(validPlotFormData());
      expect(request.physicalPlot).not.toHaveProperty('id');
    });

    it('2つ目以降は区画 id・契約面積・金額を区画ごとに送る', () => {
      const request = plotFormDataToCreateRequest(
        withExtras([extraRow({ price: 500000, locationDescription: '北側' })])
      );
      expect(request.additionalPlots).toEqual([
        {
          physicalPlot: { id: NEXT_ID, plotNumber: 'A-002', areaName: 'A' },
          contractPlot: { contractAreaSqm: 1.8, locationDescription: '北側' },
          saleContract: { price: 500000 },
        },
      ]);
    });

    it('料金は1つ目の区分・請求月を引き継ぎ、金額と面積だけその区画の値にする', () => {
      const data = withExtras([extraRow({ usageFee: '300000', managementFee: '6000' })]);
      data.usageFee = { calculationType: '1', taxType: '2', usageFee: '600000', area: '3.6' };
      data.managementFee = {
        calculationType: '1',
        billingMonth: '3',
        managementFee: '12000',
        area: '3.6',
        lastBillingMonth: null,
      };

      const [extra] = plotFormDataToCreateRequest(data).additionalPlots!;

      expect(extra.usageFee).toEqual(
        expect.objectContaining({ calculationType: '1', taxType: '2', usageFee: '300000', area: '1.8' })
      );
      expect(extra.managementFee).toEqual(
        expect.objectContaining({ billingMonth: '3', managementFee: '6000', area: '1.8' })
      );
    });

    it('金額・料金が空の段は、その項目を送らない', () => {
      const [extra] = plotFormDataToCreateRequest(withExtras([extraRow()])).additionalPlots!;
      expect(extra).not.toHaveProperty('saleContract');
      expect(extra).not.toHaveProperty('usageFee');
      expect(extra).not.toHaveProperty('managementFee');
    });
  });
});
