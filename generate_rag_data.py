#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
生成RAG向量数据库的模拟数据
"""

import os
import json
import random
import datetime
from langchain_community.vectorstores import Chroma
from langchain_community.embeddings import OpenAIEmbeddings
from langchain.text_splitter import CharacterTextSplitter

# 模拟数据生成函数
def generate_analysis_reports():
    """生成空间分析报告数据"""
    regions = ["社区A", "社区B", "社区C", "社区D", "社区E", "社区F", "社区G", "社区H", "社区I", "社区J"]
    reports = []
    
    risk_factors = ["老人密度高", "医疗资源不足", "社区服务薄弱", "告警频发", "交通不便", "家庭支持薄弱"]
    shortage_types = ["医疗资源不足", "社区服务薄弱", "告警频发", "高风险事件占比高", "交通不便", "家庭支持薄弱", "老人密度高"]
    
    for region in regions:
        # 风险评估报告
        risk_level = random.choice(["高风险", "中风险", "低风险"])
        main_risk = random.choice(risk_factors)
        
        risk_report = {
            "type": "空间分析报告",
            "region": region,
            "report_type": "风险评估",
            "content": f"{region}风险评估报告：\n" \
                      f"- 风险等级：{risk_level}\n" \
                      f"- 主要风险因素：{main_risk}\n" \
                      f"- 建议措施：{get_risk_suggestion(main_risk)}",
            "created_at": datetime.datetime.now().strftime("%Y-%m-%d"),
            "source": "api",
            "metadata": {
                "region": region,
                "risk_level": risk_level,
                "risk_factors": [main_risk],
                "report_type": "risk_assessment"
            }
        }
        
        # 短缺分析报告
        shortage_type = random.choice(shortage_types)
        priority = random.choice(["高", "中", "低"])
        
        shortage_report = {
            "type": "空间分析报告",
            "region": region,
            "report_type": "短缺分析",
            "content": f"{region}短缺分析报告：\n" \
                      f"- 短缺类型：{shortage_type}\n" \
                      f"- 优先级：{priority}\n" \
                      f"- 建议措施：{get_shortage_suggestion(shortage_type)}",
            "created_at": datetime.datetime.now().strftime("%Y-%m-%d"),
            "source": "api",
            "metadata": {
                "region": region,
                "shortage_type": shortage_type,
                "priority": priority,
                "report_type": "shortage_analysis"
            }
        }
        
        reports.extend([risk_report, shortage_report])
    
    return reports

def get_risk_suggestion(risk_factor):
    """根据风险因素生成建议"""
    suggestions = {
        "老人密度高": "增加养老服务设施，优化医疗资源配置，加强社区巡访",
        "医疗资源不足": "增加医院点位，建立社区医疗服务站，提供巡回医疗服务",
        "社区服务薄弱": "扩建社区服务中心，增加服务项目，延长服务时间",
        "告警频发": "加强设备巡检，提高老人安全意识，建立预警机制",
        "交通不便": "优化道路建设，配置助老接驳车辆，改善出行条件",
        "家庭支持薄弱": "引入邻里互助，组织志愿者服务，建立关爱机制"
    }
    return suggestions.get(risk_factor, "加强综合管理，优化资源配置")

def get_shortage_suggestion(shortage_type):
    """根据短缺类型生成建议"""
    suggestions = {
        "医疗资源不足": "增加医院点位，建立社区医疗服务站，提供巡回医疗服务",
        "社区服务薄弱": "扩建社区服务中心，增加服务项目，延长服务时间",
        "告警频发": "加强设备巡检，提高老人安全意识，建立预警机制",
        "高风险事件占比高": "建立高风险老人一对一干预，加强安全监控，完善应急预案",
        "交通不便": "优化道路建设，配置助老接驳车辆，改善出行条件",
        "家庭支持薄弱": "引入邻里互助，组织志愿者服务，建立关爱机制",
        "老人密度高": "增加养老服务设施，优化医疗资源配置，加强社区巡访"
    }
    return suggestions.get(shortage_type, "加强综合管理，优化资源配置")

def generate_policy_documents():
    """生成养老服务政策数据"""
    policies = [
        {
            "type": "养老服务政策",
            "title": "社区养老服务补贴政策",
            "content": "为支持社区养老服务发展，政府提供以下补贴：\n" \
                      "1. 新建养老服务设施补贴：每平方米1000元\n" \
                      "2. 运营补贴：每床位每月200元\n" \
                      "3. 特殊老人服务补贴：每人每月300元\n" \
                      "4. 补贴申请流程：向社区服务中心提交申请，经审核后发放",
            "created_at": "2026-01-15",
            "source": "government",
            "metadata": {
                "policy_type": "补贴政策",
                "effective_date": "2026-01-01",
                "applicable_scope": "全市"
            }
        },
        {
            "type": "养老服务政策",
            "title": "居家养老服务标准",
            "content": "居家养老服务应包括以下内容：\n" \
                      "1. 生活照料：助餐、助浴、助洁、助行\n" \
                      "2. 医疗护理：健康监测、用药指导、康复护理\n" \
                      "3. 精神慰藉：聊天陪伴、心理疏导、文化娱乐\n" \
                      "4. 服务标准：服务人员需持证上岗，服务质量定期评估",
            "created_at": "2026-02-10",
            "source": "government",
            "metadata": {
                "policy_type": "服务标准",
                "effective_date": "2026-02-01",
                "applicable_scope": "全市"
            }
        },
        {
            "type": "养老服务政策",
            "title": "老年人健康管理实施办法",
            "content": "为加强老年人健康管理，实施以下措施：\n" \
                      "1. 建立健康档案：为60岁以上老人建立健康档案\n" \
                      "2. 定期体检：每年为老人提供一次免费体检\n" \
                      "3. 健康咨询：社区医生定期开展健康讲座\n" \
                      "4. 慢病管理：对高血压、糖尿病等慢病患者进行规范管理",
            "created_at": "2026-03-05",
            "source": "government",
            "metadata": {
                "policy_type": "健康管理",
                "effective_date": "2026-03-01",
                "applicable_scope": "全市"
            }
        }
    ]
    return policies

def generate_service_guides():
    """生成社区服务指南数据"""
    guides = [
        {
            "type": "社区服务指南",
            "title": "社区服务中心服务内容",
            "content": "社区服务中心提供以下服务：\n" \
                      "1. 日间照料：8:00-18:00，提供餐饮、娱乐、休息\n" \
                      "2. 健康咨询：每周一、三、五上午9:00-11:00\n" \
                      "3. 文化活动：每周二、四下午2:00-4:00开展\n" \
                      "4. 便民服务：代缴水电费、理发、洗衣等\n" \
                      "5. 联系方式：电话12345678，地址：社区中心大楼",
            "created_at": "2026-03-01",
            "source": "community",
            "metadata": {
                "service_type": "综合服务",
                "location": "社区中心",
                "contact": "12345678"
            }
        },
        {
            "type": "社区服务指南",
            "title": "老年人活动中心使用说明",
            "content": "老年人活动中心开放时间：\n" \
                      "- 周一至周五：8:30-17:30\n" \
                      "- 周六、周日：9:00-16:00\n" \
                      "提供以下设施和活动：\n" \
                      "1. 棋牌区：象棋、围棋、麻将\n" \
                      "2. 阅览区：报纸、杂志、书籍\n" \
                      "3. 健身区：乒乓球、羽毛球、健身器材\n" \
                      "4. 文化区：书法、绘画、手工制作",
            "created_at": "2026-03-15",
            "source": "community",
            "metadata": {
                "service_type": "文化活动",
                "location": "老年活动中心",
                "open_hours": "8:30-17:30"
            }
        },
        {
            "type": "社区服务指南",
            "title": "居家养老服务预约流程",
            "content": "居家养老服务预约流程：\n" \
                      "1. 电话预约：拨打社区服务中心电话12345678\n" \
                      "2. 现场预约：到社区服务中心前台登记\n" \
                      "3. 网上预约：通过社区公众号预约\n" \
                      "4. 服务内容：助餐、助浴、助洁、健康监测等\n" \
                      "5. 服务费用：根据服务类型和时长收取",
            "created_at": "2026-04-01",
            "source": "community",
            "metadata": {
                "service_type": "居家服务",
                "booking_method": "电话、现场、网上",
                "contact": "12345678"
            }
        }
    ]
    return guides

def generate_emergency_protocols():
    """生成应急响应预案数据"""
    protocols = [
        {
            "type": "应急响应预案",
            "title": "老年人紧急情况处理流程",
            "content": "老年人紧急情况处理流程：\n" \
                      "1. 发现紧急情况：立即拨打急救电话120\n" \
                      "2. 现场处理：保持冷静，进行必要的急救措施\n" \
                      "3. 联系家属：通知老人家属或监护人\n" \
                      "4. 送医治疗：配合急救人员将老人送往医院\n" \
                      "5. 后续跟进：了解老人病情，提供必要的帮助",
            "created_at": "2026-02-20",
            "source": "emergency",
            "metadata": {
                "protocol_type": "紧急处理",
                "applicable_scope": "社区",
                "contact": "120"
            }
        },
        {
            "type": "应急响应预案",
            "title": "社区突发事件应急预案",
            "content": "社区突发事件应急预案：\n" \
                      "1. 火灾：立即拨打119，组织疏散，使用灭火器\n" \
                      "2. 地震：迅速疏散到安全地带，避免拥挤\n" \
                      "3. 疫情：做好个人防护，配合疫情防控措施\n" \
                      "4. 极端天气：减少外出，做好防寒保暖或防暑降温\n" \
                      "5. 应急物资：准备必要的应急物资，如食品、水、药品等",
            "created_at": "2026-03-10",
            "source": "emergency",
            "metadata": {
                "protocol_type": "突发事件",
                "applicable_scope": "社区",
                "contacts": "119, 110, 120"
            }
        }
    ]
    return protocols

def generate_care_knowledge():
    """生成老人照护知识数据"""
    knowledge = [
        {
            "type": "老人照护知识",
            "title": "老年人日常照护指南",
            "content": "老年人日常照护指南：\n" \
                      "1. 饮食：均衡营养，低盐低脂，多吃蔬菜水果\n" \
                      "2. 运动：适量运动，如散步、太极拳等\n" \
                      "3. 休息：保证充足睡眠，规律作息\n" \
                      "4. 用药：按时服药，注意药物副作用\n" \
                      "5. 安全：防滑防摔，避免单独外出",
            "created_at": "2026-01-20",
            "source": "health",
            "metadata": {
                "knowledge_type": "日常照护",
                "target_group": "老年人"
            }
        },
        {
            "type": "老人照护知识",
            "title": "老年人常见疾病预防与护理",
            "content": "老年人常见疾病预防与护理：\n" \
                      "1. 高血压：定期监测血压，规律服药，低盐饮食\n" \
                      "2. 糖尿病：控制血糖，合理饮食，适量运动\n" \
                      "3. 骨质疏松：补充钙和维生素D，避免跌倒\n" \
                      "4. 心脑血管疾病：控制血脂，戒烟限酒，保持心情舒畅\n" \
                      "5. 认知障碍：多动脑，保持社交，早期干预",
            "created_at": "2026-02-25",
            "source": "health",
            "metadata": {
                "knowledge_type": "疾病护理",
                "target_group": "老年人"
            }
        }
    ]
    return knowledge

def generate_facility_manuals():
    """生成设施使用说明数据"""
    manuals = [
        {
            "type": "设施使用说明",
            "title": "社区健身设施使用指南",
            "content": "社区健身设施使用指南：\n" \
                      "1. 使用前：进行热身运动，检查设施安全性\n" \
                      "2. 使用中：按照说明正确操作，避免过度运动\n" \
                      "3. 使用后：清理设施，保持卫生\n" \
                      "4. 注意事项：老人使用时需有人陪伴，避免单独使用\n" \
                      "5. 维护保养：定期检查设施，发现问题及时报告",
            "created_at": "2026-03-20",
            "source": "facility",
            "metadata": {
                "facility_type": "健身设施",
                "location": "社区广场",
                "safety_tips": "需有人陪伴"
            }
        },
        {
            "type": "设施使用说明",
            "title": "社区医疗设施使用指南",
            "content": "社区医疗设施使用指南：\n" \
                      "1. 血压计：每天固定时间测量，保持正确姿势\n" \
                      "2. 血糖仪：按照说明书操作，定期校准\n" \
                      "3. 急救箱：了解基本急救知识，定期检查药品有效期\n" \
                      "4. 康复器材：在专业人员指导下使用\n" \
                      "5. 注意事项：使用前请阅读说明书，如有不适及时停止",
            "created_at": "2026-04-10",
            "source": "facility",
            "metadata": {
                "facility_type": "医疗设施",
                "location": "社区服务中心",
                "safety_tips": "专业指导"
            }
        }
    ]
    return manuals

def generate_all_documents():
    """生成所有模拟数据"""
    documents = []
    documents.extend(generate_analysis_reports())
    documents.extend(generate_policy_documents())
    documents.extend(generate_service_guides())
    documents.extend(generate_emergency_protocols())
    documents.extend(generate_care_knowledge())
    documents.extend(generate_facility_manuals())
    return documents

def init_vector_db(documents, persist_directory="./vector_db"):
    """初始化向量数据库"""
    # 确保目录存在
    os.makedirs(persist_directory, exist_ok=True)
    
    # 初始化嵌入模型（使用OpenAI，需要设置API密钥）
    # 注意：这里使用了环境变量，实际使用时需要设置OPENAI_API_KEY
    embeddings = OpenAIEmbeddings()
    
    # 文本分块器
    text_splitter = CharacterTextSplitter(
        chunk_size=512,
        chunk_overlap=128
    )
    
    # 准备文档
    texts = []
    metadatas = []
    
    for doc in documents:
        # 分块
        chunks = text_splitter.split_text(doc["content"])
        # 添加到列表
        texts.extend(chunks)
        # 为每个分块添加元数据
        for _ in chunks:
            metadata = doc.get("metadata", {})
            metadata.update({
                "type": doc["type"],
                "created_at": doc["created_at"],
                "source": doc["source"]
            })
            if "title" in doc:
                metadata["title"] = doc["title"]
            if "region" in doc:
                metadata["region"] = doc["region"]
            metadatas.append(metadata)
    
    # 创建向量存储
    vectorstore = Chroma(
        collection_name="spatial_governance",
        embedding_function=embeddings,
        persist_directory=persist_directory
    )
    
    # 添加文档
    vectorstore.add_texts(
        texts=texts,
        metadatas=metadatas
    )
    
    # 持久化
    vectorstore.persist()
    
    print(f"向量数据库初始化完成，共添加 {len(texts)} 个文档分块")
    return vectorstore

def save_raw_data(documents, output_file="./rag_raw_data.json"):
    """保存原始数据到JSON文件"""
    with open(output_file, 'w', encoding='utf-8') as f:
        json.dump(documents, f, ensure_ascii=False, indent=2)
    print(f"原始数据已保存到 {output_file}")

if __name__ == "__main__":
    # 生成所有文档
    all_documents = generate_all_documents()
    
    # 保存原始数据
    save_raw_data(all_documents)
    
    # 初始化向量数据库
    # 注意：需要设置OPENAI_API_KEY环境变量
    # init_vector_db(all_documents)
    
    # 打印统计信息
    print(f"\n生成的数据统计：")
    print(f"总文档数：{len(all_documents)}")
    
    # 按类型统计
    type_count = {}
    for doc in all_documents:
        doc_type = doc["type"]
        type_count[doc_type] = type_count.get(doc_type, 0) + 1
    
    print("\n按类型统计：")
    for doc_type, count in type_count.items():
        print(f"{doc_type}：{count} 个")
    
    print("\n模拟数据生成完成！")
    print("请设置OPENAI_API_KEY环境变量后，取消init_vector_db函数的注释以初始化向量数据库")
