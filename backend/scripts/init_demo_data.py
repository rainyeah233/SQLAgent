"""初始化演示用 MySQL 业务库（建 8 张表 + 生成模拟数据）。

这个脚本是**一次性**的环境准备工具，不参与应用运行时：
应用只读业务库，绝不建表、绝不写数据，所以新环境要先在这里把演示数据灌进去。

表结构直接取自 training_corpus.get_ddls()，保证与向量库里的 RAG 训练数据说的是同一套表。
生成的数据规模（随机种子固定，每次跑出来的数据完全一致）：
  - 电子产品星型：dim_product 800 / dim_location 7 / dim_calendar 366 / fact_sales_electronics 55,231
  - 服装星型：    dim_clothing_product 2,000 / dim_clothing_customer 5,000 / dim_clothing_calendar 366 / fact_sales_clothing 20,000

⚠️ 警告：脚本会先 DROP 掉这 8 张同名表再重建，会清空这些表里已有的数据。
   除非加 --yes 参数，否则运行前会让你确认。

用法（在 backend 目录下执行）：
    python scripts/init_demo_data.py           # 交互确认后再执行
    python scripts/init_demo_data.py --yes     # 跳过确认（CI / 重建演示库时用）
"""

import argparse  # 解析命令行参数
import datetime  # 生成日历表用
import random  # 生成模拟数据用
import sys  # 改模块搜索路径
from pathlib import Path  # 处理路径

import pymysql  # 同步 MySQL 驱动，这个脚本是离线批处理，不需要异步
from pydantic_settings import BaseSettings, SettingsConfigDict  # 只读 MySQL 配置用

# 脚本在 scripts/ 下运行，要把 backend 根目录加进 sys.path 才能 import app
BACKEND_DIR = Path(__file__).resolve().parent.parent  # 当前文件的上一层就是 backend/
sys.path.insert(0, str(BACKEND_DIR))  # 加到搜索路径最前面


class MySQLSettings(BaseSettings):
    """只认 MySQL 连接信息的轻量配置。

    故意不用 app.config.Settings：那个类要求 .env 里 LLM、Embedding 等字段全部齐全，
    但本脚本只管造 MySQL 演示数据，不该因为没配大模型就报错。
    """

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",  # .env 路径
        env_file_encoding="utf-8",
        extra="ignore",  # 忽略 .env 里其余无关的键
    )
    mysql_host: str
    mysql_port: int = 3306
    mysql_database: str
    mysql_user: str
    mysql_password: str


from training_corpus import get_ddls  # 8 条建表语句，与向量库训练数据同源

# 固定随机种子，保证每次生成的数据可复现（换机器重跑得到同样的数据）
random.seed(20241221)

# 建表顺序：先维度表、后事实表（事实表有外键指向维度表）
TABLE_ORDER = [
    "dim_product",
    "dim_location",
    "dim_calendar",
    "fact_sales_electronics",
    "dim_clothing_product",
    "dim_clothing_customer",
    "dim_clothing_calendar",
    "fact_sales_clothing",
]


def ensure_database(settings: MySQLSettings) -> None:
    """确保目标库存在。

    新环境往往只有 MySQL 服务、还没建过 sqlagent 库，直接连库会报 Unknown database，
    所以先连服务器把库建出来（IF NOT EXISTS，重复执行不会动已有库）。
    """
    server_conn = pymysql.connect(
        host=settings.mysql_host,
        port=settings.mysql_port,
        user=settings.mysql_user,
        password=settings.mysql_password,
        charset="utf8mb4",
        autocommit=True,  # CREATE DATABASE 需要自动提交才生效
        connect_timeout=10,
    )
    try:
        with server_conn.cursor() as cur:
            cur.execute(
                f"CREATE DATABASE IF NOT EXISTS `{settings.mysql_database}` "
                "DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci"
            )
        print(f"数据库已就绪: {settings.mysql_database}")
    finally:
        server_conn.close()


def connect(settings: MySQLSettings):
    """连上目标库（utf8mb4，保证中文正常）。"""
    return pymysql.connect(
        host=settings.mysql_host,
        port=settings.mysql_port,
        user=settings.mysql_user,
        password=settings.mysql_password,
        database=settings.mysql_database,
        charset="utf8mb4",
        autocommit=False,  # 手动 commit，出错可以整体回滚
        connect_timeout=10,
    )


# ==================== 维度表数据生成 ====================


def gen_dim_location() -> list[tuple]:
    """7 个发货城市，与业务文档描述一致。"""
    cities = ["北京", "上海", "广州", "深圳", "杭州", "武汉", "成都"]
    return [(i + 1, city) for i, city in enumerate(cities)]  # location_sk 从 1 开始


def gen_dim_product() -> list[tuple]:
    """800 个电子产品：品牌 + 品类 + 型号编码。"""
    brands = [
        "OPPO", "小米", "苹果", "华为", "三星", "vivo",
        "荣耀", "联想", "戴尔", "索尼", "美的", "格力",
    ]
    categories = [
        "投影仪", "智能手机", "电视", "耳机", "平板",
        "笔记本", "冰箱", "洗衣机", "空调", "音箱",
    ]
    series = ["X", "Pro", "Max", "Air", "Plus", "S", "Ultra", "Mini"]
    rows = []
    sk = 1
    # 品牌 × 品类 两两组合，循环加型号，凑满 800 条
    while len(rows) < 800:
        for brand in brands:
            for category in categories:
                if len(rows) >= 800:
                    break
                model_no = random.randint(1, 99)  # 型号数字
                name = f"{brand} {category} {random.choice(series)}{model_no}"
                rows.append((sk, name, brand, category))
                sk += 1
    return rows


def gen_calendar_2024() -> list[tuple]:
    """2024 年日历（闰年 366 天），含英文月份/星期名。"""
    rows = []
    month_en = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December",
    ]
    week_en = [
        "Monday", "Tuesday", "Wednesday", "Thursday",
        "Friday", "Saturday", "Sunday",
    ]
    start = datetime.date(2024, 1, 1)
    for offset in range(366):
        d = start + datetime.timedelta(days=offset)
        rows.append((
            d.strftime("%Y%m%d"),  # date_id: YYYYMMDD
            d,  # date
            d.year,
            d.month,
            d.day,
            d.weekday(),  # 0=周一 ... 6=周日
            month_en[d.month - 1],
            week_en[d.weekday()],
        ))
    return rows


def gen_dim_clothing_product(n: int = 2000) -> list[tuple]:
    """2000 个服装商品。"""
    brands = [
        "Puma", "ZARA", "Dior", "Calvin Klein", "波司登",
        "美特斯邦威", "优衣库", "太平鸟", "海澜之家", "森马",
    ]
    # 大类 -> 子类列表（与业务文档里的字段说明对应）
    category_map = {
        "裙装": ["百褶裙", "连衣裙", "半身裙"],
        "运动": ["运动内衣", "运动裤", "运动外套"],
        "内衣": ["睡衣", "文胸", "保暖内衣"],
        "下装": ["牛仔裤", "打底裤", "休闲裤"],
        "上装": ["西装", "卫衣", "衬衫"],
        "配饰": ["袖扣", "腰带", "围巾"],
    }
    materials = ["蕾丝", "牛仔布", "羊毛", "涤纶", "混纺", "雪纺", "棉"]
    colors = ["卡其", "绿色", "银灰", "粉色", "印花", "香槟金", "白色", "深蓝", "黑色"]
    sizes = ["XS", "S", "M", "L", "XL", "XXL", "32"]
    seasons = ["春季", "夏季", "秋季", "冬季", "四季"]
    rows = []
    for sk in range(1, n + 1):
        brand = random.choice(brands)
        category = random.choice(list(category_map.keys()))
        sub_category = random.choice(category_map[category])
        name = f"{brand} {category}{sub_category}{sk:04d}"
        rows.append((
            sk,
            name,
            brand,
            category,
            sub_category,
            random.choice(materials),
            random.choice(colors),
            random.choice(sizes),
            random.choice(seasons),
        ))
    return rows


def gen_dim_clothing_customer(n: int = 5000) -> list[tuple]:
    """5000 个客户，含中文姓名、性别、年龄、手机、地址。"""
    surnames = list("赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜")
    given = [
        "伟", "芳", "娜", "秀英", "敏", "静", "丽", "强", "磊", "军",
        "洋", "勇", "艳", "杰", "涛", "明", "超", "霞", "平", "刚",
        "桂英", "文", "辉", "婷", "欣",
    ]
    prov_city = [
        ("北京市", ["朝阳区", "海淀区", "东城区", "西城区"]),
        ("上海市", ["浦东新区", "徐汇区", "静安区", "黄浦区"]),
        ("广东省广州市", ["天河区", "越秀区", "海珠区", "番禺区"]),
        ("广东省深圳市", ["南山区", "福田区", "宝安区", "龙岗区"]),
        ("浙江省杭州市", ["西湖区", "滨江区", "余杭区", "拱墅区"]),
        ("湖北省武汉市", ["洪山区", "武昌区", "江汉区", "汉阳区"]),
        ("四川省成都市", ["武侯区", "锦江区", "高新区", "成华区"]),
    ]
    roads = ["人民路", "中山路", "建设路", "解放路", "和平路", "新华路", "长江路"]
    rows = []
    for sk in range(1, n + 1):
        name = random.choice(surnames) + random.choice(given)
        gender = random.choice(["男", "女"])
        age = random.randint(18, 65)
        phone = (
            random.choice(["138", "139", "136", "137", "158", "159", "186"])
            + "".join(random.choices("0123456789", k=8))
        )
        province, districts = random.choice(prov_city)
        address = f"{province}{random.choice(districts)}{random.choice(roads)}{random.randint(1, 999)}号"
        rows.append((sk, name, gender, age, phone, address))
    return rows


def gen_clothing_calendar_2024() -> list[tuple]:
    """服装日历表：按月份映射季节（3-5 春、6-8 夏、9-11 秋、12-2 冬）。"""

    def season_of(month: int) -> str:
        """月份 → 季节。"""
        if month in (3, 4, 5):
            return "春季"
        if month in (6, 7, 8):
            return "夏季"
        if month in (9, 10, 11):
            return "秋季"
        return "冬季"

    rows = []
    start = datetime.date(2024, 1, 1)
    for offset in range(366):
        d = start + datetime.timedelta(days=offset)
        rows.append((d.strftime("%Y%m%d"), d, d.year, d.month, d.day, season_of(d.month)))
    return rows


# ==================== 事实表数据生成 ====================

# 电子品类基准价区间（元）
ELECTRONICS_BASE_PRICE = {
    "投影仪": (1500, 6000),
    "智能手机": (1500, 9000),
    "电视": (2000, 12000),
    "耳机": (199, 1999),
    "平板": (1500, 6000),
    "笔记本": (3500, 15000),
    "冰箱": (1800, 9000),
    "洗衣机": (1500, 8000),
    "空调": (2000, 10000),
    "音箱": (199, 2999),
}

# 服装品类基准价区间（元）
CLOTHING_BASE_PRICE = {
    "裙装": (199, 899),
    "运动": (129, 699),
    "内衣": (99, 499),
    "下装": (159, 799),
    "上装": (199, 1299),
    "配饰": (49, 599),
}


def gen_fact_sales_electronics(products: list[tuple], n: int = 55231) -> list[tuple]:
    """电子销售事实表 55,231 行。

    金额关系：price = list_price × (1 - discount_rate/100)，discount_rate 是折扣百分比。
    """
    # 按 product_sk 记下品类，方便生成时取对应价格区间
    category_by_sk = {row[0]: row[3] for row in products}
    warranty_choices = [6, 12, 18, 24, 36]
    rows = []
    for _ in range(n):
        product_sk = random.randint(1, len(products))
        location_sk = random.randint(1, 7)  # 7 个城市
        date_id = f"2024{random.randint(1, 12):02d}{random.randint(1, 28):02d}"  # 1-28 日都在日历表内
        low, high = ELECTRONICS_BASE_PRICE[category_by_sk[product_sk]]
        list_price = round(random.uniform(low, high), 2)  # 原价
        discount_rate = round(random.uniform(0, 45), 2)  # 折扣百分比
        price = round(list_price * (1 - discount_rate / 100), 2)  # 实售价
        quantity = random.randint(1, 5)
        review_count = random.randint(0, 5000)
        positive_rate = round(random.uniform(82, 100), 2)  # 好评率
        warranty_months = random.choice(warranty_choices)
        rows.append((
            product_sk, location_sk, date_id, price, quantity,
            list_price, discount_rate, review_count, positive_rate, warranty_months,
        ))
    return rows


def gen_fact_sales_clothing(
    products: list[tuple], customers: list[tuple], n: int = 20000
) -> list[tuple]:
    """服装销售事实表 20,000 行。

    金额关系：total_amount = price × quantity；discount_amount = (list_price - price) × quantity。
    """
    category_by_sk = {row[0]: row[3] for row in products}
    sales_people = ["张伟", "李娜", "王芳", "刘强", "陈静", "杨洋", "赵敏", "黄磊", "周婷", "吴刚"]
    logistics_list = ["顺丰速运", "中通快递", "圆通速递", "京东物流", "EMS"]
    pay_methods = ["微信支付", "支付宝", "银行卡", "信用卡"]
    return_reasons = ["尺码不合适", "质量问题", "不喜欢", "发错货"]
    rows = []
    for i in range(1, n + 1):
        order_id = f"CL2024{i:07d}"  # 订单号：CL + 2024 + 7 位序号
        date_id = f"2024{random.randint(1, 12):02d}{random.randint(1, 28):02d}"
        product_sk = random.randint(1, len(products))
        customer_sk = random.randint(1, len(customers))
        low, high = CLOTHING_BASE_PRICE[category_by_sk[product_sk]]
        list_price = round(random.uniform(low, high), 2)  # 标准价
        # 8% 概率无折扣，其余给 1~40% 折扣
        discount_pct = 0 if random.random() < 0.08 else random.uniform(1, 40)
        price = round(list_price * (1 - discount_pct / 100), 2)  # 实售价
        quantity = random.randint(1, 3)
        total_amount = round(price * quantity, 2)  # 订单总金额
        discount_amount = round((list_price - price) * quantity, 2)  # 优惠金额
        channel = "线上" if random.random() < 0.7 else "线下"
        payment = random.choice(pay_methods)
        returned = random.random() < 0.05  # 5% 退货率
        is_returned = "是" if returned else "否"
        return_reason = random.choice(return_reasons) if returned else ""
        # 评分偏向 4~5 星
        review_star = random.choices([1, 2, 3, 4, 5], weights=[2, 4, 10, 30, 54])[0]
        sales_person = random.choice(sales_people)
        logistics = random.choice(logistics_list)
        rows.append((
            order_id, date_id, product_sk, customer_sk, price, quantity,
            total_amount, list_price, discount_amount, channel, payment,
            is_returned, return_reason, review_star, sales_person, logistics,
        ))
    return rows


# ==================== 建表 + 写入 ====================


def insert_batch(cursor, sql: str, rows: list[tuple], batch_size: int = 2000) -> None:
    """分批 executemany，避免单条 SQL 过大撑爆内存。"""
    for start in range(0, len(rows), batch_size):
        cursor.executemany(sql, rows[start:start + batch_size])


def main(assume_yes: bool = False) -> None:
    """建库、建表、灌数据、打印各表行数核对。

    assume_yes=True 时跳过交互确认（bootstrap.py 串联调用时用）。
    参数解析放在 __main__ 块里，这样被当模块导入时不会去读别人的命令行。
    """
    settings = MySQLSettings()  # 只读 .env 里的 MySQL 配置
    if not assume_yes:
        print(f"即将连接: {settings.mysql_host}:{settings.mysql_port}/{settings.mysql_database}")
        print("⚠️  下面 8 张同名表会被 DROP 重建，表里已有的数据会全部丢失：")
        for table in TABLE_ORDER:
            print(f"      - {table}")
        if input("确认继续？输入 yes 继续：").strip().lower() != "yes":
            print("已取消，未做任何改动。")
            return

    ensure_database(settings)  # 库不存在就先建出来
    conn = connect(settings)  # 连库
    cur = conn.cursor()

    print(f"连接成功: {settings.mysql_host}/{settings.mysql_database}")

    # 1. 按外键逆序删旧表，再按 DDL 建新表
    for table in reversed(TABLE_ORDER):
        cur.execute(f"DROP TABLE IF EXISTS `{table}`")
    for ddl in get_ddls():
        cur.execute(ddl)  # 建表语句来自 training_corpus，与向量库训练数据同源

    # 2. 插入维度表
    locations = gen_dim_location()
    products = gen_dim_product()
    calendar = gen_calendar_2024()
    clothing_products = gen_dim_clothing_product(2000)
    clothing_customers = gen_dim_clothing_customer(5000)
    clothing_calendar = gen_clothing_calendar_2024()

    insert_batch(
        cur,
        "INSERT INTO dim_location (location_sk, location_name) VALUES (%s, %s)",
        locations,
    )
    insert_batch(
        cur,
        "INSERT INTO dim_product (product_sk, product_name, brand, category) VALUES (%s, %s, %s, %s)",
        products,
    )
    insert_batch(
        cur,
        "INSERT INTO dim_calendar (date_id, date, year, month, day, day_of_week, month_name, day_name) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
        calendar,
    )
    insert_batch(
        cur,
        "INSERT INTO dim_clothing_product (product_sk, product_name, brand, category, sub_category, "
        "material, color, size, season) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)",
        clothing_products,
    )
    insert_batch(
        cur,
        "INSERT INTO dim_clothing_customer (customer_sk, customer_name, customer_gender, customer_age, "
        "customer_phone, customer_address) VALUES (%s, %s, %s, %s, %s, %s)",
        clothing_customers,
    )
    insert_batch(
        cur,
        "INSERT INTO dim_clothing_calendar (date_id, date, year, month, day, season) "
        "VALUES (%s, %s, %s, %s, %s, %s)",
        clothing_calendar,
    )

    # 3. 插入事实表（数据量大，分批 3000 条提交）
    electronics_sales = gen_fact_sales_electronics(products, 55231)
    clothing_sales = gen_fact_sales_clothing(clothing_products, clothing_customers, 20000)

    insert_batch(
        cur,
        "INSERT INTO fact_sales_electronics (product_sk, location_sk, date_id, price, quantity, "
        "list_price, discount_rate, review_count, positive_rate, warranty_months) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
        electronics_sales,
        batch_size=3000,
    )
    insert_batch(
        cur,
        "INSERT INTO fact_sales_clothing (order_id, date_id, product_sk, customer_sk, price, quantity, "
        "total_amount, list_price, discount_amount, channel, payment, is_returned, return_reason, "
        "review_star, sales_person, logistics) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
        clothing_sales,
        batch_size=3000,
    )

    conn.commit()  # 全部写完才提交，中途报错可以整体回滚

    # 4. 打印各表行数核对
    print("\n各表行数：")
    for table in TABLE_ORDER:
        cur.execute(f"SELECT COUNT(*) FROM `{table}`")
        print(f"  {table}: {cur.fetchone()[0]}")

    cur.close()
    conn.close()
    print("\n完成。")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="初始化演示用 MySQL 业务库")
    parser.add_argument(
        "--yes",
        action="store_true",
        help="跳过交互确认（会清空这 8 张同名表）",
    )
    args = parser.parse_args()
    main(assume_yes=args.yes)
