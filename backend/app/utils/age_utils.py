"""Age utility functions for content personalization."""

from datetime import date
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from ..models import AgeRange, Child


def calculate_age(age_range_lower: int, age_range_upper: Optional[int] = None) -> int:
    """
    Calculate a representative age in years based on declared age range.
    
    Args:
        age_range_lower: The lower bound of the age range (required)
        age_range_upper: The upper bound of the age range (optional, can be None)
    
    Returns:
        Representative age in years (uses lower bound, minimum 3 for personalization)
    """
    # Use the lower bound as the representative age
    # This is conservative — ensures we don't overestimate maturity
    age = age_range_lower
    
    # Enforce minimum age for personalization purposes (same as original)
    return max(age, 3)


async def get_age_range_for_age(age: int, db: AsyncSession) -> Optional[AgeRange]:
    """
    Look up the matching age range for a given age.

    Args:
        age: Age in years
        db: AsyncSession for database access

    Returns:
        Matching AgeRange or None if not found
    """
    stmt = select(AgeRange).where(
        AgeRange.min_age <= age,
        (AgeRange.max_age.is_(None)) | (AgeRange.max_age >= age),
        AgeRange.is_active == True
    )
    result = await db.execute(stmt)
    return result.scalars().first()


async def get_age_range_for_child(child: Child, db: AsyncSession) -> Optional[AgeRange]:
    """
    Get the age range for a child.

    Args:
        child: Child object
        db: AsyncSession for database access

    Returns:
        Matching AgeRange or None if not found
    """
    age = calculate_age(child.age_range_lower, child.age_range_upper)
    return await get_age_range_for_age(age, db)
